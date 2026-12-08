"""JL05 공고 추출 프롬프트 조정용 실행기 (05 문서 4.2: 프롬프트는 조정용 TUNE 20건으로만 고친다).

서버(ExtractPrompt·ExtractValidator)와 같은 프롬프트·입력·호출 설정·검증으로 GMS 를 직접 부르고,
공고마다 남은 항목과 버린 항목(이유 포함)을 data/eval/extract_tune/<버전>/ 에 저장한다.

- 시스템 프롬프트는 ExtractPrompt.java 의 SYSTEM 을 그대로 읽는다 (복사본을 따로 두지 않는다).
- v1·v2 의 knownSkills 는 서버처럼 앞 공고에서 나온 기술 이름을 차례로 쌓는다 (v3 부터 입력에서 뺐다).
- 키는 저장소 루트 .env 의 AI_API_KEY 를 읽고, 출력·파일 어디에도 쓰지 않는다.

사용: python -X utf8 data/scripts/tune_extract.py [--ids 2,3] [--split TUNE]
"""
import argparse
import csv
import json
import re
import textwrap
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PROMPT_JAVA = ROOT / "backend/src/main/java/com/ssafy/jobslab/domain/ai/service/ExtractPrompt.java"
POSTINGS = ROOT / "data/seed/postings_v1/job_posting.csv"
DICTIONARY = ROOT / "data/seed/dictionary_v1/seed_dictionary_v1.sql"
OUT = ROOT / "data/eval/extract_tune"
OUT_EVAL = ROOT / "data/eval/extract_eval"  # 최종 평가(정답 확정 뒤)용. 프롬프트를 고친 뒤에는 쓰지 않는다

BASE_URL = "https://gms.ssafy.io/gmsapi/api.openai.com/v1"
MODEL = "gpt-4o-mini"
MAX_BODY = 12_000
TYPES = {"REQUIRED", "PREFERRED", "UNSPECIFIED"}
JOB_ROLES = {"1": "백엔드", "2": "프론트엔드", "3": "데이터 엔지니어링", "4": "QA"}  # job_role.name 과 같게


def read_env_key():
    for line in (ROOT / ".env").read_text(encoding="utf-8").splitlines():
        if line.startswith("AI_API_KEY="):
            return line.split("=", 1)[1].strip().strip('"')
    raise SystemExit("AI_API_KEY 가 .env 에 없다")


def read_prompt():
    java = PROMPT_JAVA.read_text(encoding="utf-8")
    system = re.search(r'SYSTEM = """\n(.*?)""";', java, re.S).group(1)
    version = re.search(r'VERSION = "([^"]+)"', java).group(1)
    return version, textwrap.dedent(system).rstrip("\n\t ")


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


def call(key, system, user):
    payload = {"model": MODEL, "temperature": 0.2, "max_tokens": 3000,
               "response_format": {"type": "json_object"},
               "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}]}
    req = urllib.request.Request(BASE_URL + "/chat/completions", data=json.dumps(payload).encode("utf-8"),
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
    parser.add_argument("--out-dir", type=Path, metavar="DIR",
                        help="결과를 <버전> 하위 폴더 대신 이 폴더에 바로 쓴다 (공식 평가 반복 실행용, run_extract_final_eval.py). "
                             "결과 파일이 이미 있으면 --skip-existing 없이는 거부한다")
    args = parser.parse_args()
    if args.split == "EVAL" and not args.final_eval:
        parser.error("평가용(EVAL)은 최종 평가 때만 돌린다. 맞으면 --final-eval 을 함께 준다")
    if args.report:
        report(args.report, OUT_EVAL if args.split == "EVAL" else OUT, args.out_dir)
        return
    if args.out_dir and args.out_dir.exists() and not args.skip_existing and any(args.out_dir.glob("[0-9]*.json")):
        parser.error(f"{args.out_dir} 에 결과 파일이 이미 있다. 덮어쓰지 않는다 (다른 폴더를 주거나 --skip-existing)")

    key = read_env_key()
    version, system = read_prompt()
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
        content, usage, latency = call(key, system, user)
        kept, dropped, moved, failure = validate(content, body, competency_ids)
        for k in kept:
            if k["skill"] and k["skill"].lower() not in {s.lower() for s in known_skills}:
                known_skills.append(k["skill"])
        result = {"postingId": int(p["id"]), "title": p["title"], "company": p["company"], "jobRoleId": int(p["job_role_id"]),
             "promptVersion": version, "model": MODEL, "usage": usage, "latencyMs": latency,
                  "failure": failure, "kept": kept, "dropped": dropped, "movedQuotes": moved, "raw": content}
        (out / f"{p['id']}.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
        row = summary_row(result)
        summary.append(row)
        print(json.dumps(row, ensure_ascii=False))
    (out / "summary.json").write_text(json.dumps({"promptVersion": version, "model": MODEL, "postings": summary,
                                                  "knownSkills": known_skills}, ensure_ascii=False, indent=2),
                                      encoding="utf-8")


if __name__ == "__main__":
    main()
