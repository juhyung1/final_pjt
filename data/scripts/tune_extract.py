"""JL05 공고 추출 프롬프트 조정용 실행기 (05 문서 4.2: 프롬프트는 조정용 TUNE 20건으로만 고친다).

서버(ExtractPrompt·ExtractValidator)와 같은 프롬프트·입력·호출 설정·검증으로 GMS 를 직접 부르고,
공고마다 남은 항목과 버린 항목(이유 포함)을 data/eval/extract_tune/<버전>/ 에 저장한다.

- 시스템 프롬프트는 ExtractPrompt.java 의 SYSTEM 을 그대로 읽는다 (복사본을 따로 두지 않는다).
- v1·v2 의 knownSkills 는 서버처럼 앞 공고에서 나온 기술 이름을 차례로 쌓는다 (v3 부터 입력에서 뺐다).
- 키는 저장소 루트 .env 의 AI_API_KEY 를 읽고, 출력·파일 어디에도 쓰지 않는다.

프롬프트 버전 (--prompt-version): v5 는 05 문서 3.4 의 예전 동작(후처리 없음, temperature 0.2)을 그대로 다시 낼 때,
v6(기본)은 서버와 같은 하이브리드: AI 결과 뒤에 허용 목록(extract-allowlist-v1.txt, 서버와 같은 파일)의 이름을
본문에서 찾아 유형 UNSPECIFIED 로 더하고 temperature 0 으로 부른다. --model·--temperature 로 추출 전용 설정을 바꿔 본다.
v5 와 v6 는 프롬프트 글이 같다 (ExtractPrompt.SYSTEM).

호출 주소는 .env 의 AI_BASE_URL (백엔드와 같은 이름), 없으면 SSAFY GMS. 결과·summary.json 에는 호스트(baseUrlHost)만 적고 키·경로는 적지 않는다.

사용: python -X utf8 data/scripts/tune_extract.py [--ids 2,3] [--split TUNE] [--prompt-version v5|v6] [--model M] [--temperature T]
자체 점검 (AI 호출 없음): python -X utf8 data/scripts/tune_extract.py --self-test
"""
import argparse
import csv
import hashlib
import json
import re
import textwrap
import time
import urllib.request
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[2]
PROMPT_JAVA = ROOT / "backend/src/main/java/com/ssafy/jobslab/domain/ai/service/ExtractPrompt.java"
POSTINGS = ROOT / "data/seed/postings_v1/job_posting.csv"
DICTIONARY = ROOT / "data/seed/dictionary_v1/seed_dictionary_v1.sql"
OUT = ROOT / "data/eval/extract_tune"
OUT_EVAL = ROOT / "data/eval/extract_eval"  # 최종 평가(정답 확정 뒤)용. 프롬프트를 고친 뒤에는 쓰지 않는다

ALLOWLIST = ROOT / "backend/src/main/resources/ai/extract-allowlist-v1.txt"  # 서버(ExtractAllowList)와 같은 파일
ALIAS_MANUAL = ROOT / "data/seed/skill_alias_v1/skill_alias_manual.csv"  # 운영 skill_alias 시드의 원본 (AUTO 줄만 별칭으로 쓴다)

BASE_URL = "https://gms.ssafy.io/gmsapi/api.openai.com/v1"  # 기본값. .env 의 AI_BASE_URL 이 있으면 그 값 (base_url())
APP_YML = ROOT / "backend/src/main/resources/application.yml"
MODEL = "gpt-4o-mini"  # v5(예전 서버)를 다시 낼 때만 쓰는 모델. v6 는 server_extract_model()
# 프롬프트 버전별 기본값. v5 = 후처리 없음·temperature 0.2 (예전 서버), v6 = 후처리·temperature 0 (서버 기본, AI_EXTRACT_TEMPERATURE)
PROMPT_VERSIONS = {"v5": {"label": "extract-v5", "temperature": 0.2, "post_process": False},
                   "v6": {"label": "extract-v6", "temperature": 0.0, "post_process": True}}
MAX_BODY = 12_000
TYPES = {"REQUIRED", "PREFERRED", "UNSPECIFIED"}
JOB_ROLES = {"1": "백엔드", "2": "프론트엔드", "3": "데이터 엔지니어링", "4": "QA"}  # job_role.name 과 같게


def read_env_value(name):
    """저장소 루트 .env 의 name 값 (없거나 .env 가 없으면 None). 값은 출력하지 않는다."""
    env = ROOT / ".env"
    if env.exists():
        for line in env.read_text(encoding="utf-8").splitlines():
            if line.startswith(name + "="):
                return line.split("=", 1)[1].strip().strip('"') or None
    return None


def server_extract_model():
    """서버와 같은 순서: .env 의 AI_EXTRACT_MODEL, 없으면 application.yml 의 기본값."""
    default = re.search(r"\$\{AI_EXTRACT_MODEL:([^}]+)\}", APP_YML.read_text(encoding="utf-8")).group(1)
    return read_env_value("AI_EXTRACT_MODEL") or default


def read_env_key():
    key = read_env_value("AI_API_KEY")
    if not key:
        raise SystemExit("AI_API_KEY 가 .env 에 없다")
    return key


def base_url():
    """백엔드(application.yml 의 AI_BASE_URL)처럼: .env 에 AI_BASE_URL 이 있으면 그 값, 없으면 SSAFY GMS 주소."""
    return (read_env_value("AI_BASE_URL") or BASE_URL).rstrip("/")


def base_url_host():
    """결과 메타데이터용 호스트 (키·경로 제외). GMS 인지 OpenAI 직접인지 구분한다."""
    return urlparse(base_url()).hostname


def read_prompt(prompt_version=None):
    """(버전 이름, 시스템 프롬프트). prompt_version 을 주면(v5|v6) 그 버전 이름으로 낸다: v5 와 v6 는 프롬프트 글이 같아
    ExtractPrompt.java 의 SYSTEM 을 그대로 쓰되, 서버 VERSION 이 요청한 v6 보다 낮으면 멈춘다."""
    java = PROMPT_JAVA.read_text(encoding="utf-8")
    system = re.search(r'SYSTEM = """\n(.*?)""";', java, re.S).group(1)
    version = re.search(r'VERSION = "([^"]+)"', java).group(1)
    if prompt_version:
        label = PROMPT_VERSIONS[prompt_version]["label"]
        if prompt_version == "v6" and version != label:
            raise SystemExit(f"ExtractPrompt.VERSION 이 {version} 이라 v6 를 낼 수 없다")
        version = label
    return version, textwrap.dedent(system).rstrip("\n\t ")


def read_allowlist(path=ALLOWLIST):
    """허용 목록: 한 줄에 이름 하나, # 줄과 빈 줄은 무시, 중복은 처음 것만 (서버 ExtractAllowList.parse 와 같다)."""
    names = []
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line and not line.startswith("#") and line not in names:
            names.append(line)
    return names


def load_alias_keys(path=ALIAS_MANUAL):
    """같은 기술로 볼 이름 묶음: {정규화한 alias 또는 canonical: 정규화한 canonical}. 서버는 skill·skill_alias 표를 쓴다."""
    keys = {}
    for r in csv.DictReader(path.open(encoding="utf-8")):
        if r["decision"] == "AUTO":
            keys[norm(r["canonical"])] = norm(r["canonical"])
            keys[norm(r["alias"])] = norm(r["canonical"])
    return keys


def allowlist_digest(names):
    """허용 목록 내용의 짧은 해시 (결과 파일에 적어 이어 돌릴 때 목록이 바뀌지 않았는지 본다)."""
    return hashlib.sha256("\n".join(names).encode("utf-8")).hexdigest()[:12]


def run_settings(version, model, temperature, post_process, allow_names, host):
    """결과 파일에 적는 실행 설정. --skip-existing 으로 이어 돌릴 때 현재 인자와 같아야 한다."""
    return {"promptVersion": version, "model": model, "temperature": temperature,
            "postProcess": "allowlist-v1" if post_process else None,
            "allowListDigest": allowlist_digest(allow_names) if post_process else None,
            "baseUrlHost": host}  # 호스트가 다르면(GMS ↔ OpenAI 직접) 공급자가 섞이므로 이어 돌리지 않는다


def check_resumable(prev, settings, label):
    """저장된 결과 prev 를 이어 돌릴 때 재사용해도 되는지: 설정이 하나라도 다르거나 설정 정보가 없으면 멈춘다."""
    missing = [k for k in settings if k not in prev]
    if missing:
        raise SystemExit(f"{label}: 저장된 결과에 설정 정보({', '.join(missing)})가 없어 이어 돌릴 수 없다 (다른 --out-dir 로 새로 돌린다)")
    diff = [f"{k}: 저장 {prev[k]!r} ≠ 지금 {v!r}" for k, v in settings.items() if prev[k] != v]
    if diff:
        raise SystemExit(f"{label}: 저장된 결과와 설정이 달라 이어 돌릴 수 없다 ({'; '.join(diff)})")


def post_process(body, kept, allow_names, alias_keys):
    """서버 ExtractPostProcessor 와 같다: 허용 목록 이름이 본문에 한 단어로 있는데 AI 가 뽑지 않았으면(별칭 포함 같은 기술)
    유형 UNSPECIFIED 로 더한다. 인용은 그 이름이 처음 나오는 본문 한 줄이다. 차이: 서버는 사전(skill)에 없는 이름을 건너뛰고
    역량 id 를 사전에서 정하지만, 여기는 사전이 없어 모두 더하고 competencyId 는 비운다."""
    def akey(name):
        n = norm(name)
        return alias_keys.get(n, n)

    seen = {akey(k["skill"]) for k in kept if k["skill"]}
    added = []
    for name in allow_names:
        if not contains_name(body, name) or akey(name) in seen:
            continue
        line = line_with_name(body, name, 0)
        if line is None:
            continue
        seen.add(akey(name))
        added.append({"competencyId": None, "skill": name, "requirementType": "UNSPECIFIED",
                      "quote": body[line[0]:line[1]], "quoteStart": utf16(body, line[0]), "quoteEnd": utf16(body, line[1]),
                      "source": "allowlist"})
    return kept + added


def read_competencies():
    sql = DICTIONARY.read_text(encoding="utf-8")
    block = sql[sql.index("INSERT INTO competency"):]
    block = block[:block.index(";")]
    return [{"id": int(i), "name": n} for i, n in re.findall(r"\((\d+), \d+, '([^']+)', 'v1'\)", block)]


def locate(body, quote):
    """서버 ExtractValidator.locate 와 같다: 글자 그대로, 없으면 공백 차이만 무시."""
    at = body.find(quote)
    if at >= 0:
        return at, at + len(quote)
    normalized, origin, space = [], [], False
    for i, ch in enumerate(body):
        if ch.isspace():
            if not space and normalized:
                normalized.append(" ")
                origin.append(i)
            space = True
        else:
            normalized.append(ch)
            origin.append(i)
            space = False
    target = re.sub(r"\s+", " ", quote.strip())
    at = "".join(normalized).find(target) if target else -1
    if at < 0:
        return None
    return origin[at], origin[at + len(target) - 1] + 1


def locate_quote(body, quote, skill):
    """서버 ExtractValidator.locateQuote 와 같다: 못 찾은 여러 줄 인용은 한 줄씩 찾는다."""
    span = locate(body, quote)
    if span or "\n" not in quote:
        return span
    best = None
    for line in quote.splitlines():
        line = line.strip()
        if not line or locate(body, line) is None:
            continue
        ok = contains_name(line, skill) if skill else len(line) >= 10
        if ok and (best is None or len(line) > len(best)):
            best = line
    return locate(body, best) if best else None


def validate(content, body, competency_ids):
    """서버 ExtractValidator.validate 와 같다. 네 번째 값은 서버가 실패로 보는 이유(없으면 None)."""
    try:
        root = json.loads(content)
    except json.JSONDecodeError:
        return [], [{"reason": "INVALID_JSON", "item": content[-200:]}], [], "INVALID_JSON"
    if not isinstance(root, dict):
        return [], [], [], "INVALID_JSON"
    if not isinstance(root.get("requirements"), list):
        return [], [], [], "NO_REQUIREMENTS"
    kept, dropped, seen, moved = [], [], set(), []
    for r in root["requirements"]:
        def drop(reason):
            dropped.append({"reason": reason, "item": r})
        if not isinstance(r, dict):  # 서버도 객체가 아닌 항목은 버린다
            drop("NOT_OBJECT")
            continue
        if len(kept) == 30:
            drop("MAX_ITEMS")
            continue
        cid, rtype = r.get("competencyId"), r.get("requirementType")
        quote = (r.get("quote") or "").strip() if isinstance(r.get("quote"), str) else None
        skill = r.get("skill").strip() if isinstance(r.get("skill"), str) and r.get("skill").strip() else None
        if not isinstance(cid, int) or cid not in competency_ids:
            drop("UNKNOWN_COMPETENCY")
            continue
        if not isinstance(rtype, str) or rtype.upper() not in TYPES:
            drop("UNKNOWN_TYPE")
            continue
        if not quote or len(quote) > 300 or (skill and len(skill) > 100):
            drop("TOO_LONG_OR_EMPTY")
            continue
        span = locate_quote(body, quote, skill)
        if span is None:
            drop("QUOTE_NOT_FOUND")
            continue
        if skill and not contains_name(body[span[0]:span[1]], skill):
            line = line_with_name(body, skill, span[0])
            if line:
                span = line
                moved.append(skill)
        key = ("s", skill.lower()) if skill else ("c", cid)
        if key in seen:
            drop("DUPLICATE")
            continue
        seen.add(key)
        kept.append({"competencyId": cid, "skill": skill, "requirementType": rtype.upper(),
                     "quote": body[span[0]:span[1]], "quoteStart": utf16(body, span[0]),
                     "quoteEnd": utf16(body, span[1])})
    return kept, dropped, moved, ("NO_VALID_REQUIREMENT" if not kept and dropped else None)


def utf16(body, index):
    """파이썬 글자 위치를 서버(Java)와 같은 UTF-16 위치로 바꾼다. 이모지 같은 글자는 Java 에서 2칸이다."""
    return len(body[:index].encode("utf-16-le")) // 2


def norm(text):
    return re.sub(r"[\s.\-_/]", "", text.lower())


def contains_name(text, name):
    """서버 ExtractValidator.containsName 과 같다: 표기 차이는 무시하고 앞뒤가 영문자·숫자면 다른 이름 (Java ≠ JavaScript)."""
    n = norm(name)
    if not n:
        return False
    pattern = "(?<![A-Za-z0-9])" + r"[\s.\-_/]*".join(re.escape(c) for c in n) + "(?![A-Za-z0-9])"
    return re.search(pattern, text, re.IGNORECASE) is not None


def line_with_name(body, name, start_from):
    """서버 ExtractValidator.lineWithName 과 같다: 기술 이름이 든 줄, 인용 위치 뒤를 먼저."""
    first, pos = None, 0
    for raw in body.split("\n"):
        s = pos + (len(raw) - len(raw.lstrip()))
        e = pos + len(raw.rstrip())
        if e > s and e - s <= 300 and contains_name(body[s:e], name):
            if s >= start_from:
                return s, e
            first = first or (s, e)
        pos += len(raw) + 1
    return first


def call(key, system, user, model=MODEL, temperature=0.2):
    payload = {"model": model, "temperature": temperature, "max_tokens": 3000,
               "response_format": {"type": "json_object"},
               "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}]}
    req = urllib.request.Request(base_url() + "/chat/completions", data=json.dumps(payload).encode("utf-8"),
                                 headers={"Content-Type": "application/json", "Authorization": "Bearer " + key})
    start = time.time()
    with urllib.request.urlopen(req, timeout=60) as res:
        data = json.loads(res.read().decode("utf-8"))
    choice = data["choices"][0]
    usage = dict(data.get("usage", {}), finish_reason=choice.get("finish_reason"))
    return choice["message"]["content"], usage, int((time.time() - start) * 1000)


def failure_of(d):
    """결과 파일의 서버 실패 이유. failure 필드가 없는 예전 결과는 같은 규칙으로 다시 판단한다."""
    if "failure" in d:
        return d["failure"]
    if any(x["reason"] == "INVALID_JSON" for x in d["dropped"]):
        return "INVALID_JSON"
    return "NO_VALID_REQUIREMENT" if not d["kept"] and d["dropped"] else None


def summary_row(d):
    """결과 파일 하나로 summary.json 의 한 줄을 만든다 (--skip-existing 으로 건너뛴 공고도 같은 값)."""
    kept = d["kept"]
    return {"id": str(d["postingId"]), "failed": failure_of(d) is not None, "kept": len(kept),
            "dropped": len(d["dropped"]),
            "types": {t: sum(1 for k in kept if k["requirementType"] == t) for t in sorted(TYPES)},
            "skills": sum(1 for k in kept if k["skill"]), "tokens": d["usage"].get("total_tokens"),
            "ms": d.get("latencyMs")}


def report(version, root=OUT, directory=None):
    """버전의 결과 파일을 모아 자동 지표를 낸다. 정답 라벨이 없으므로 F1 이 아니라 품질 신호다.
    directory 를 주면 root/version 대신 그 폴더를 읽고 쓴다 (--out-dir).

    - 본문에 없는 기술: 기술 이름(공백·점·하이픈 무시)이 본문 어디에도 없다 → 지어냈거나 knownSkills 를 베꼈을 가능성
    - 인용에 없는 기술: 기술 이름이 인용 문장에 없다 → 근거 문장을 잘못 골랐을 가능성 (한글 표기 등 정규화 때문일 수도 있다)
    """
    directory = directory or root / version
    csv.field_size_limit(10 ** 8)
    bodies = {p["id"]: p["body"][:MAX_BODY] for p in csv.DictReader(POSTINGS.open(encoding="utf-8"))}
    total = {"postings": 0, "failed": 0, "kept": 0, "dropped": {}, "types": {t: 0 for t in sorted(TYPES)},
             "skills": 0, "skillNotInBody": [], "skillNotInQuote": 0, "movedQuotes": 0, "tokens": 0}
    for f in sorted(directory.glob("[0-9]*.json"), key=lambda x: int(x.stem)):
        d = json.loads(f.read_text(encoding="utf-8"))
        total["postings"] += 1
        total["tokens"] += d["usage"].get("total_tokens", 0)
        body = norm(bodies[str(d["postingId"])])
        if failure_of(d):
            total["failed"] += 1
        total["movedQuotes"] += len(d.get("movedQuotes", []))
        for x in d["dropped"]:
            total["dropped"][x["reason"]] = total["dropped"].get(x["reason"], 0) + 1
        for k in d["kept"]:
            total["kept"] += 1
            total["types"][k["requirementType"]] += 1
            if k["skill"]:
                total["skills"] += 1
                if norm(k["skill"]) not in body:
                    total["skillNotInBody"].append(f'{d["postingId"]}:{k["skill"]}')
                if norm(k["skill"]) not in norm(k["quote"]):
                    total["skillNotInQuote"] += 1
    print(json.dumps(total, ensure_ascii=False, indent=1))
    (directory / "report.json").write_text(json.dumps(total, ensure_ascii=False, indent=2), encoding="utf-8")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--ids", help="공고 id 쉼표 목록 (기본: split 전체)")
    parser.add_argument("--skip-existing", action="store_true", help="이미 결과 파일이 있는 공고는 건너뛴다")
    parser.add_argument("--split", default="TUNE", choices=["TUNE", "EVAL"],
                        help="평가용(EVAL)은 최종 평가 때만, --final-eval 과 함께")
    parser.add_argument("--final-eval", action="store_true", help="평가용 실행 확인 (정답 확정 뒤, 프롬프트 고정 후 한 번)")
    parser.add_argument("--report", metavar="VERSION", help="호출하지 않고 그 버전 결과의 자동 지표만 낸다")
    parser.add_argument("--prompt-version", choices=sorted(PROMPT_VERSIONS), default="v6",
                        help="v6(기본): 허용 목록 후처리 + temperature 0. v5: 후처리 없이 temperature 0.2 (예전 동작을 다시 낼 때)")
    parser.add_argument("--model", help=f"추출에 쓸 모델 (기본: v6 는 서버의 AI_EXTRACT_MODEL, v5 는 {MODEL})")
    parser.add_argument("--temperature", type=float, help="기본: v6 는 0, v5 는 0.2 (서버 AI_EXTRACT_TEMPERATURE)")
    parser.add_argument("--self-test", action="store_true", help="후처리·허용 목록 자체 점검 (AI 호출 없음)")
    parser.add_argument("--out-dir", type=Path, metavar="DIR",
                        help="결과를 <버전> 하위 폴더 대신 이 폴더에 바로 쓴다 (공식 평가 반복 실행용, run_extract_final_eval.py). "
                             "결과 파일이 이미 있으면 --skip-existing 없이는 거부한다")
    args = parser.parse_args()
    if args.self_test:
        self_test()
        return
    if args.split == "EVAL" and not args.final_eval:
        parser.error("평가용(EVAL)은 최종 평가 때만 돌린다. 맞으면 --final-eval 을 함께 준다")
    if args.report:
        report(args.report, OUT_EVAL if args.split == "EVAL" else OUT, args.out_dir)
        return
    if args.out_dir and args.out_dir.exists() and not args.skip_existing and any(args.out_dir.glob("[0-9]*.json")):
        parser.error(f"{args.out_dir} 에 결과 파일이 이미 있다. 덮어쓰지 않는다 (다른 폴더를 주거나 --skip-existing)")

    key = read_env_key()
    model = args.model or (server_extract_model() if args.prompt_version == "v6" else MODEL)
    print(f"모델 {model} (gpt-4o 는 mini 보다 크레딧을 훨씬 많이 쓴다)")
    version, system = read_prompt(args.prompt_version)
    setting = PROMPT_VERSIONS[args.prompt_version]
    temperature = setting["temperature"] if args.temperature is None else args.temperature
    allow_names = read_allowlist() if setting["post_process"] else []
    alias_keys = load_alias_keys() if setting["post_process"] else {}
    settings = run_settings(version, model, temperature, setting["post_process"], allow_names, base_url_host())
    competencies = read_competencies()
    competency_ids = {c["id"] for c in competencies}
    csv.field_size_limit(10 ** 8)
    postings = [p for p in csv.DictReader(POSTINGS.open(encoding="utf-8")) if p["eval_split"] == args.split]
    if args.ids:
        wanted = set(args.ids.split(","))
        postings = [p for p in postings if p["id"] in wanted]

    out = args.out_dir or (OUT_EVAL if args.split == "EVAL" else OUT) / version
    out.mkdir(parents=True, exist_ok=True)
    known_skills, summary = [], []
    for p in postings:
        body = p["body"][:MAX_BODY]
        done = out / f"{p['id']}.json"
        if args.skip_existing and done.exists():
            prev = json.loads(done.read_text(encoding="utf-8"))
            check_resumable(prev, settings, done.name)
            for k in prev["kept"]:
                if k["skill"] and k["skill"].lower() not in {s.lower() for s in known_skills}:
                    known_skills.append(k["skill"])
            summary.append(summary_row(prev))
            continue
        data = {"posting": {"title": p["title"], "company": p["company"], "jobRole": JOB_ROLES[p["job_role_id"]]},
                "competencies": competencies, "body": body}
        if version in ("extract-v1", "extract-v2"):  # v3 부터 이미 있는 기술 이름을 주지 않는다
            data = {**data, "knownSkills": known_skills[:300]}
            data["body"] = data.pop("body")
        user = ("아래 <data> 는 채용 공고 데이터다. 규칙에 맞춰 JSON 으로 요구 역량을 뽑아라.\n<data>\n"
                + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n</data>")
        content, usage, latency = call(key, system, user, model, temperature)
        kept, dropped, moved, failure = validate(content, body, competency_ids)
        if setting["post_process"] and not failure:  # 서버도 검증에 실패한 응답에는 후처리를 하지 않는다
            kept = post_process(body, kept, allow_names, alias_keys)
        for k in kept:
            if k["skill"] and k["skill"].lower() not in {s.lower() for s in known_skills}:
                known_skills.append(k["skill"])
        result = {"postingId": int(p["id"]), "title": p["title"], "company": p["company"], "jobRoleId": int(p["job_role_id"]),
             **settings, "usage": usage, "latencyMs": latency,
                  "failure": failure, "kept": kept, "dropped": dropped, "movedQuotes": moved, "raw": content}
        (out / f"{p['id']}.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
        row = summary_row(result)
        summary.append(row)
        print(json.dumps(row, ensure_ascii=False))
    (out / "summary.json").write_text(json.dumps({**settings,
                                                  "postings": summary,
                                                  "knownSkills": known_skills}, ensure_ascii=False, indent=2),
                                      encoding="utf-8")


def self_test():
    """후처리·허용 목록 점검 (AI 호출 없음). 서버 ExtractPostProcessorTest 와 같은 규칙을 확인한다."""
    body = ("[담당 업무]\n- Kafka 기반 파이프라인을 운영합니다\n[자격 요건]\n- Java와 Spring Boot 기반 서버 개발 경험\n"
            "- JavaScript 또는 JS 경험\n[우대 사항]\n- Google Cloud, Go 경험\n- Kafka 운영 경험")
    alias = {"js": "javascript", "javascript": "javascript", "golang": "go", "go": "go"}
    ai = [{"competencyId": 1, "skill": "Spring Boot", "requirementType": "REQUIRED", "quote": "x", "quoteStart": 0, "quoteEnd": 1}]
    out = post_process(body, ai, ["Kafka", "Java", "Rust", "JS", "JavaScript", "Go", "Golang", "KAFKA"], alias)
    names = [k["skill"] for k in out]
    assert names == ["Spring Boot", "Kafka", "Java", "JS", "Go"], names  # Rust 없음, JS·JavaScript·KAFKA 중복 한 번, Go ≠ Google
    assert all(k["requirementType"] == "UNSPECIFIED" and k["source"] == "allowlist" for k in out[1:])
    assert out[0] is ai[0] and out[0]["requirementType"] == "REQUIRED"
    kafka = out[1]
    assert kafka["quote"] == "- Kafka 기반 파이프라인을 운영합니다" and body[kafka["quoteStart"]:kafka["quoteEnd"]] == kafka["quote"]
    # AI 가 별칭으로 뽑았으면 같은 기술을 다시 더하지 않는다
    again = post_process(body, [{"skill": "javascript", "requirementType": "PREFERRED"}], ["JS", "JavaScript", "Java"], alias)
    assert [k["skill"] for k in again] == ["javascript", "Java"], again
    # 허용 목록 파일은 서버와 같은 파일, 주석·빈 줄·중복 없음
    names = read_allowlist()
    assert len(names) == 67 and len(set(names)) == 67 and all(not n.startswith("#") for n in names), len(names)
    assert {"Spring Boot", "Kafka", "k8s"} <= set(names) and not {"Vue", "WebSocket"} & set(names)
    keys = load_alias_keys()
    assert keys[norm("Golang")] == norm("Go") and keys[norm("Go")] == norm("Go")
    # 버전 기본값: v5 는 예전 동작, v6 는 서버 기본
    assert PROMPT_VERSIONS["v5"] == {"label": "extract-v5", "temperature": 0.2, "post_process": False}
    assert PROMPT_VERSIONS["v6"]["temperature"] == 0.0 and PROMPT_VERSIONS["v6"]["post_process"]
    assert read_prompt("v5")[0] == "extract-v5" and read_prompt("v6")[0] == "extract-v6"
    assert read_prompt("v5")[1] == read_prompt("v6")[1]
    # 이어 돌리기(--skip-existing): 저장된 결과의 설정이 지금과 다르거나 설정 정보가 없으면 멈춘다
    names = read_allowlist()
    now = run_settings("extract-v6", "gpt-4o-mini", 0.0, True, names, "gms.ssafy.io")
    assert now["allowListDigest"] == allowlist_digest(names) and run_settings("extract-v5", "gpt-4o-mini", 0.2, False, names, "gms.ssafy.io")["allowListDigest"] is None
    check_resumable({**now, "kept": []}, now, "ok.json")  # 같으면 통과
    for changed in ({"model": "gpt-4o"}, {"temperature": 0.2}, {"promptVersion": "extract-v5"}, {"postProcess": None},
                    {"allowListDigest": "000000000000"}, {"baseUrlHost": "api.openai.com"}):
        try:
            check_resumable({**now, **changed}, now, "x.json")
            raise AssertionError(f"설정이 달라도 이어 돌리려 했다: {changed}")
        except SystemExit as e:
            assert "달라" in str(e)
    for gone in now:  # 설정 정보가 하나라도 없는 예전 결과는 거부
        try:
            check_resumable({k: v for k, v in now.items() if k != gone}, now, "old.json")
            raise AssertionError(f"설정 정보 없이 이어 돌리려 했다: {gone}")
        except SystemExit as e:
            assert "없어" in str(e)
    # 호출 주소: .env 의 AI_BASE_URL 이 있으면 그 값, 없으면 GMS. 메타데이터에는 호스트만 (키·경로 없음)
    global read_env_value
    real = read_env_value
    try:
        read_env_value = lambda name: "https://api.openai.com/v1/" if name == "AI_BASE_URL" else None
        assert base_url() == "https://api.openai.com/v1" and base_url_host() == "api.openai.com"
        read_env_value = lambda name: None
        assert base_url() == BASE_URL and base_url_host() == "gms.ssafy.io"
    finally:
        read_env_value = real
    print("self-test ok")


if __name__ == "__main__":
    main()
