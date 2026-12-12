"""공고 40건(조정용 TUNE 20 + 평가용 EVAL 20)의 요구 역량·기술 시드를 만든다.
(파일 이름은 처음 조정용 20건만 넣던 때 그대로 둔다. 경로·문서 참조가 많다.)

입력: data/eval/extract_tune/<버전>/<공고id>.json, data/eval/extract_eval/<버전>/<공고id>.json 의 kept
      (실제 AI 추출 결과 중 서버 검사기와 인용 위치 검사를 통과한 항목). 기본 버전은 extract-v5.
      data/seed/postings_v1/job_posting.csv (공고 본문·평가 구분)
      사람 정답: 평가용 data/eval/extract_gold, 조정용 일부 10건 data/eval/extract_tune_gold (labels.csv·aliases.csv)
출력: data/seed/requirements_v1/seed_requirements_v1.sql

규칙은 서버 AiJobRunner.saveRequirements 와 같다.
- 기술 이름은 대소문자 무시로 찾고, 없으면 그 항목의 역량 아래 새 기술로 만든다.
- 기술이 있으면 competency_id 는 비우고, 없으면 역량만 둔다.
- 한 공고 안에서 같은 기술(없으면 같은 역량)은 처음 것만 넣는다.
- 기술의 역량은 처음 나온 AI 항목의 역량을 쓰되, 수동 지정표(skill_competency_manual.csv)에 있는 기술은 지정표를 따른다.
  AI가 협업 도구·화면 디자인 도구 등을 엉뚱한 역량에 묶은 것을 고친다 (12/10 실제 화면 점검 11번).
  이미 시드가 들어간 DB도 맞도록 지정 기술은 UPDATE 문도 함께 쓴다.
  지정표에 있는데 입력에 없는 기술은 기본 실행에서는 멈추고(오타 방지), --tune-only·--no-gold-filter 에서는 건너뛴다.
다른 점: 검수 상태를 APPROVED 로 넣는다 (시연용 시드. 항목마다 사람이 승인한 것은 아니다).

사람이 뺀 요구 (requirement_exclusion_manual.csv):
- 근거 문장과 맞지 않는다고 사람이 확인한 항목은 검수 상태 EXCLUDED 로 넣는다 (관리자 검수의 "제외"와 같다).
  공백 분석 등은 EXCLUDED 를 세지 않는다. 행은 남겨 관리자 검수 화면에서 판단이 보이게 한다.
- 공고 id·역량 id(기술이 있으면 기술 이름)·인용 시작 위치로 찾는다. 기본 실행에서 표의 줄이 입력에서 안 맞으면 멈춘다(오타 방지).
- 이 시드가 이미 APPROVED 로 들어간 DB도 맞도록 UPDATE 문을 함께 쓴다 (사람이 검수한 줄은 건드리지 않는다).
  운영 DB 는 같은 UPDATE 를 backend/migrations 새 파일로 반영한다 (시드는 새 DB 에만 들어간다).

사람 정답 필터 (기본 켬, --no-gold-filter 로 끔):
- 정답이 있는 공고(평가용 20건, 조정용 10건)는 정답에 있는 기술의 항목만 넣고, 유형은 정답의 유형으로 바꾼다.
  기술 이름 비교는 eval_extract.py 의 정규화·별칭(aliases.csv) 함수를 그대로 쓴다.
  정답에 없는 기술(AI 가 잘못 뽑은 것)은 뺀다. 정답에 있는데 AI 가 놓친 기술은 넣지 않는다 (AI 인용 위치가 없다).
- 정답과 같은 기술인지 볼 때 평가 정규화·별칭으로 먼저 맞추고, 안 맞으면 A3 기술 별칭 사전
  (skill_alias_manual.csv 의 AUTO 줄)으로 양쪽을 대표 이름으로 바꿔 다시 맞춘다 (k8s ↔ kubernetes).
  A3 로만 맞은 기술은 A3 대표 이름으로 시드에 넣어 05번 별칭 시드가 합칠 일이 없게 한다. 유형은 정답을 따른다.
  평가용 정답 별칭 파일·eval_extract.py 는 건드리지 않으므로 평가 점수는 그대로다.
- 기술 없이 역량만 있는 항목은 정답이 판정하지 않으므로 AI 결과 그대로 둔다.
- 정답이 없는 조정용 10건은 AI 결과 그대로 둔다.

평가용(EVAL) 정답(labels.csv)에 평가용 20건이 모두 있어야 실행된다 (정답 확정 전에 결과를 시드로 보는 일을 막는다).
--tune-only 를 주면 조정용 20건만 넣는다 (예전 동작).
다시 실행해도 같은 결과가 나오고, SQL 도 여러 번 넣어도 중복되지 않게 만든다.

실행: python -I data/scripts/build_requirements_tune_v1.py [--version extract-v5] [--no-gold-filter] [--tune-only]   (저장소 루트에서)
"""
import argparse
import csv
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Path(__file__).resolve().parent))  # python -I 는 스크립트 폴더를 경로에 넣지 않는다
import eval_extract  # noqa: E402  (정답 읽기·기술 이름 정규화를 평가 스크립트와 똑같이 쓰려고 가져온다)
from build_skill_alias_v1 import key as a3_key  # noqa: E402  (A3 별칭 시드와 같은 이름 열쇠)

EXTRACT = {"TUNE": ROOT / "data/eval/extract_tune", "EVAL": ROOT / "data/eval/extract_eval"}
GOLD_DIRS = {"TUNE": ROOT / "data/eval/extract_tune_gold", "EVAL": ROOT / "data/eval/extract_gold"}
POSTINGS = ROOT / "data/seed/postings_v1/job_posting.csv"
A3_MANUAL = ROOT / "data/seed/skill_alias_v1/skill_alias_manual.csv"
SKILL_COMPETENCY = ROOT / "data/seed/requirements_v1/skill_competency_manual.csv"
COMPETENCIES = ROOT / "data/seed/dictionary_v1/competency.csv"
EXCLUSIONS = ROOT / "data/seed/requirements_v1/requirement_exclusion_manual.csv"
OUT = ROOT / "data/seed/requirements_v1/seed_requirements_v1.sql"
TYPES = {"REQUIRED", "PREFERRED", "UNSPECIFIED"}


def sql(value):
    if value is None:
        return "NULL"
    if isinstance(value, int):
        return str(value)
    return "'" + str(value).replace("\\", "\\\\").replace("'", "''") + "'"


def utf16_slice(text, start, end):
    """서버(Java)의 quoteStart·quoteEnd 는 UTF-16 위치라서 같은 방식으로 자른다."""
    data = text.encode("utf-16-le")
    return data[start * 2:end * 2].decode("utf-16-le")


def load_a3_canon():
    """A3 사전(AUTO)의 {별칭 열쇠: 대표 이름}. 한 별칭이 여러 대표를 가리키면 A3 처럼 확정하지 않고 뺀다."""
    claims = {}
    for r in csv.DictReader(A3_MANUAL.open(encoding="utf-8")):
        if (r["decision"] or "").strip() == "AUTO":
            claims.setdefault(a3_key(r["alias"].strip()), set()).add(r["canonical"].strip())
    return {k: next(iter(v)) for k, v in claims.items() if len(v) == 1}


def load_skill_competency():
    """수동 지정표 {소문자 기술 이름: 역량 id}. 역량 사전에 없는 id·같은 기술 두 줄은 멈춘다."""
    known = {int(r["id"]) for r in csv.DictReader(COMPETENCIES.open(encoding="utf-8"))}
    manual = {}
    for r in csv.DictReader(SKILL_COMPETENCY.open(encoding="utf-8")):
        name, competency_id = r["skill"].strip(), int(r["competency_id"])
        if competency_id not in known:
            sys.exit(f"{SKILL_COMPETENCY.name}: {name} 의 역량 {competency_id} 가 역량 사전에 없습니다")
        if name.lower() in manual:
            sys.exit(f"{SKILL_COMPETENCY.name}: {name} 이 두 번 있습니다")
        manual[name.lower()] = competency_id
    return manual


def load_gold(split, postings):
    """(정답 {공고id 문자열: {정규화 기술: 유형}}, 별칭). 정답 폴더가 없으면 빈 값."""
    labels = GOLD_DIRS[split] / "labels.csv"
    if not labels.exists():
        return {}, {}
    aliases = eval_extract.load_aliases(GOLD_DIRS[split] / "aliases.csv")
    gold = eval_extract.load_gold(labels, aliases)
    for pid in gold:
        if int(pid) not in postings or postings[int(pid)]["eval_split"] != split:
            sys.exit(f"{labels.parent.name}: 공고 {pid} 는 {split} 가 아닙니다")
    return gold, aliases


def inputs(postings, splits, version):
    """[(json 경로, 구분)]. 구분마다 공고 전부가 있어야 한다. 평가용은 정답이 20건 모두 확정됐을 때만."""
    files = []
    for split in splits:
        ids = {pid for pid, r in postings.items() if r["eval_split"] == split}
        if split == "EVAL":
            labeled = {int(pid) for pid in load_gold("EVAL", postings)[0]}
            if not ids <= labeled:
                sys.exit(f"평가용 정답이 아직 다 없습니다 (빠진 공고 {sorted(ids - labeled)}). 평가가 끝난 뒤에 실행")
        folder = EXTRACT[split] / version
        found = sorted((p for p in folder.glob("*.json") if p.stem.isdigit()), key=lambda p: int(p.stem))
        if {int(p.stem) for p in found} != ids:
            sys.exit(f"{folder} 의 공고가 {split} 공고 {len(ids)}건과 다릅니다 (차이 {sorted({int(p.stem) for p in found} ^ ids)})")
        files += [(p, split) for p in found]
    return files


def load_exclusions():
    """사람이 뺀 요구 {(공고 id, 열쇠, 인용 시작): 이유}. 열쇠는 기술이 있으면 's:소문자 이름', 없으면 'c:역량 id'."""
    known = {int(r["id"]) for r in csv.DictReader(COMPETENCIES.open(encoding="utf-8"))}
    out = {}
    for r in csv.DictReader(EXCLUSIONS.open(encoding="utf-8")):
        posting_id, start = int(r["posting_id"]), int(r["quote_start"])
        skill = (r.get("skill") or "").strip()
        if skill:
            key = "s:" + skill.lower()
        else:
            competency_id = int(r["competency_id"])
            if competency_id not in known:
                sys.exit(f"{EXCLUSIONS.name}: 공고 {posting_id} 의 역량 {competency_id} 가 역량 사전에 없습니다")
            key = f"c:{competency_id}"
        if not (r.get("reason") or "").strip():
            sys.exit(f"{EXCLUSIONS.name}: 공고 {posting_id} {key} 에 이유가 없습니다")
        if (posting_id, key, start) in out:
            sys.exit(f"{EXCLUSIONS.name}: 공고 {posting_id} {key} 위치 {start} 가 두 번 있습니다")
        out[(posting_id, key, start)] = r["reason"].strip()
    return out


def exclusion_update(posting_id, competency_id, name, start):
    """시드로 APPROVED 가 된 AI 요구 한 줄을 EXCLUDED 로 바꾸는 UPDATE. 사람이 검수한 줄(EDITED 등)·사람이 넣은 줄은 그대로 둔다."""
    same = (f"skill_id = (SELECT id FROM (SELECT id FROM skill WHERE LOWER(name) = LOWER({sql(name)})) s)"
            if name is not None else f"skill_id IS NULL AND competency_id = {competency_id}")
    return (f"UPDATE posting_requirement SET review_status = 'EXCLUDED' WHERE posting_id = {posting_id} AND {same} "
            f"AND quote_start = {start} AND extracted_by = 'AI' AND review_status = 'APPROVED';")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--version", default="extract-v5", help="추출 결과 폴더 이름 (기본 extract-v5)")
    parser.add_argument("--no-gold-filter", action="store_true", help="사람 정답 필터를 끈다 (AI 결과 그대로)")
    parser.add_argument("--tune-only", action="store_true", help="조정용 20건만 넣는다")
    args = parser.parse_args()
    version, use_gold = args.version, not args.no_gold_filter
    csv.field_size_limit(10_000_000)
    postings = {int(r["id"]): r for r in csv.DictReader(POSTINGS.open(encoding="utf-8"))}
    splits = ["TUNE"] if args.tune_only else ["TUNE", "EVAL"]
    files = inputs(postings, splits, version)
    a3 = load_a3_canon() if use_gold else {}

    def a3_name(name):
        """A3 대표 이름 (사전에 없으면 그대로)."""
        return a3.get(a3_key(name), name)

    golds = {split: load_gold(split, postings) for split in splits} if use_gold else {}

    skills = {}  # 소문자 이름 → (이름, 역량 id). 처음 나온 이름·역량을 쓴다 (서버가 처음 만든 것과 같음)
    rows = []  # (공고 id, 역량 id 또는 None, 기술 이름 또는 None, 유형, 인용, 시작, 끝, 검수 상태)
    exclusions = load_exclusions()
    excluded = []  # 실제로 뺀 (공고 id, 역량 id 또는 None, 기술 이름 또는 None, 인용 시작)
    stats = {}  # (구분, 정답 유무) → 집계
    for path, split in files:
        result = json.loads(path.read_text(encoding="utf-8"))
        posting_id = int(result["postingId"])
        posting = postings[posting_id]
        gold_all, aliases = golds.get(split, ({}, {}))
        gold = gold_all.get(str(posting_id))  # 정답이 있는 공고만 {정규화 기술: 유형}, 없으면 None
        gold_a3 = {}  # 같은 정답을 A3 대표 열쇠로 본 {열쇠: 유형}. 두 줄이 같은 대표면 높은 유형
        for k, t in (gold or {}).items():
            c = a3_key(a3_name(k))
            if c not in gold_a3 or eval_extract.RANK[t] < eval_extract.RANK[gold_a3[c]]:
                gold_a3[c] = t
        st = stats.setdefault((split, gold is not None), {
            "postings": 0, "kept": 0, "dropped": [], "typeChanged": 0, "inserted": 0, "missed": [],
            "competencyOnly": 0, "sameKeyTwice": 0, "viaA3": []})
        st["postings"] += 1
        seen, seen_keys, matched = set(), set(), set()
        for item in result["kept"]:
            competency_id = int(item["competencyId"])
            name = (item.get("skill") or "").strip() or None
            rtype = item["requirementType"]
            if rtype not in TYPES:
                sys.exit(f"공고 {posting_id}: 알 수 없는 유형 {rtype}")
            if utf16_slice(posting["body"], item["quoteStart"], item["quoteEnd"]) != item["quote"]:
                sys.exit(f"공고 {posting_id}: 인용 위치가 본문과 다릅니다 ({item['quote'][:30]})")
            st["kept"] += 1
            if name is None:
                st["competencyOnly"] += 1
            if gold is not None and name is not None:
                gold_key = eval_extract.key(name, aliases)
                canon = a3_key(a3_name(name))
                if gold_key in gold:
                    gold_type = gold[gold_key]
                    canon = a3_key(a3_name(gold_key))
                elif canon in gold_a3:  # A3 로만 맞았다: 대표 이름으로 넣는다
                    gold_type = gold_a3[canon]
                    new_name = a3_name(name)
                    st["viaA3"].append(f"{posting_id}:{name}→{new_name}")
                    name = new_name
                    gold_key = eval_extract.key(name, aliases)
                else:
                    st["dropped"].append(f"{posting_id}:{name}")
                    continue
                matched.add(canon)
                if gold_type != rtype:
                    st["typeChanged"] += 1
                rtype = gold_type
            if name is not None:
                skills.setdefault(name.lower(), (name, competency_id))
                key = "s:" + name.lower()
            else:
                key = f"c:{competency_id}"
            if key in seen:
                continue
            seen.add(key)
            if name is not None and gold is not None:
                if gold_key in seen_keys:
                    st["sameKeyTwice"] += 1  # 별칭으로 같은 기술인 표기가 둘 들어간다
                seen_keys.add(gold_key)
            st["inserted"] += 1
            status = "APPROVED"
            if (posting_id, key, item["quoteStart"]) in exclusions:
                status = "EXCLUDED"
                excluded.append((posting_id, None if name else competency_id, name, item["quoteStart"]))
            rows.append((posting_id, None if name else competency_id, name, rtype,
                         item["quote"], item["quoteStart"], item["quoteEnd"], status))
        if gold is not None:
            st["missed"] += [f"{posting_id}:{k}" for k in sorted(gold) if a3_key(a3_name(k)) not in matched]

    found = {(p, ("s:" + n.lower()) if n else f"c:{c}", q) for p, c, n, q in excluded}
    unused = sorted(set(exclusions) - found)
    # 지정표와 같다: 기본 실행(커밋하는 시드)에서 안 맞는 줄은 오타로 보고 멈춘다. 다른 입력에서는 건너뛰고 알린다.
    if unused and not args.tune_only and use_gold:
        sys.exit(f"{EXCLUSIONS.name}: 입력에서 찾지 못한 줄입니다 {unused}. 공고 id·역량·인용 위치를 확인하세요")

    manual = load_skill_competency()
    missing = sorted(set(manual) - set(skills))
    # 지정표는 기본 실행(40건 + 정답 필터, 커밋하는 시드)에 맞춰 쓴다. 그때만 없는 이름을 오타로 보고 멈춘다.
    # --tune-only·--no-gold-filter 는 입력이 달라 지정표의 일부 기술이 없을 수 있으므로 건너뛰고 알린다.
    if missing and not args.tune_only and use_gold:
        sys.exit(f"{SKILL_COMPETENCY.name}: 시드에 없는 기술입니다 {missing}. 이름을 확인하거나 줄을 지우세요")
    manual = {k: v for k, v in manual.items() if k in skills}
    overridden = []  # (이름, AI 역량, 지정 역량)
    for k, competency_id in sorted(manual.items()):
        name, ai_competency_id = skills[k]
        if ai_competency_id != competency_id:
            overridden.append((name, ai_competency_id, competency_id))
        skills[k] = (name, competency_id)

    lines = [
        f"-- {'조정용(TUNE) 공고 20건' if args.tune_only else '조정용·평가용 공고 40건'}의 요구 역량·기술 시드."
        " data/scripts/build_requirements_tune_v1.py 가 생성한다. 직접 고치지 않는다.",
        f"-- 출처: data/eval/extract_tune/{version}" + ("" if args.tune_only else f" · data/eval/extract_eval/{version}")
        + " (gpt-4o-mini 실제 추출 중 검사 통과 항목)"
        + (". 사람 정답이 있는 공고(평가용 20건, 조정용 10건)는 정답에 있는 기술만 넣고 유형도 정답을 따른다." if use_gold else "."),
        "-- 검수 상태는 APPROVED 지만 항목마다 사람이 승인한 것은 아니다 (시연용).",
        "-- 여러 번 넣어도 중복되지 않는다. 공고 시드(postings_v1)와 역량 사전 시드 뒤에 넣는다.",
        "SET NAMES utf8mb4;",
        "",
        "-- 기술 (이름이 이미 있으면 건너뛴다. 이름 비교는 대소문자 무시)",
    ]
    for name, competency_id in sorted(skills.values(), key=lambda s: (s[0].lower(), s[0])):
        lines.append(f"INSERT INTO skill (competency_id, name) SELECT {competency_id}, {sql(name)} FROM DUAL "
                     f"WHERE NOT EXISTS (SELECT 1 FROM skill WHERE LOWER(name) = LOWER({sql(name)}));")
    lines += ["", "-- 기술 역량 수동 지정 (skill_competency_manual.csv). 이 시드가 이미 들어간 DB도 같은 역량으로 맞춘다"]
    for k in sorted(manual):
        name, competency_id = skills[k]
        lines.append(f"UPDATE skill SET competency_id = {competency_id} "
                     f"WHERE LOWER(name) = LOWER({sql(name)}) AND competency_id <> {competency_id};")
    lines += ["", "-- 요구 역량 (같은 공고에 같은 기술·역량 요구가 이미 있으면 건너뛴다)"]
    for posting_id, competency_id, name, rtype, quote, start, end, status in rows:
        skill_id = "NULL" if name is None else f"(SELECT id FROM skill WHERE LOWER(name) = LOWER({sql(name)}))"
        same = (f"pr.skill_id = {skill_id}" if name is not None
                else f"pr.skill_id IS NULL AND pr.competency_id = {competency_id}")
        lines.append(
            "INSERT INTO posting_requirement (posting_id, competency_id, skill_id, requirement_type, quote, "
            "quote_start, quote_end, extracted_by, review_status) "
            f"SELECT {posting_id}, {sql(competency_id)}, {skill_id}, {sql(rtype)}, {sql(quote)}, {start}, {end}, "
            f"'AI', {sql(status)} FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM posting_requirement pr "
            f"WHERE pr.posting_id = {posting_id} AND {same});")
    if excluded:
        lines += ["", f"-- 사람이 뺀 요구 ({EXCLUSIONS.name}). 이 시드가 이미 APPROVED 로 들어간 DB도 제외로 맞춘다"]
        for posting_id, competency_id, name, start in excluded:
            lines.append(exclusion_update(posting_id, competency_id, name, start))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text("\n".join(lines) + "\n", encoding="utf-8", newline="\n")
    print(f"공고 {len(files)}건, 기술 {len(skills)}개, 요구 {len(rows)}개 → {OUT.relative_to(ROOT)}")
    print(f"기술 역량 수동 지정 {len(manual)}개 (AI 역량과 다른 것 {len(overridden)}개):",
          ", ".join(f"{n} {a}→{b}" for n, a, b in overridden))
    if missing:
        print(f"   이번 입력에 없어 건너뛴 지정 {len(missing)}개:", ", ".join(missing))
    print(f"사람이 뺀 요구 {len(excluded)}개 (EXCLUDED 로 넣음):",
          ", ".join(f"{p}:{n or 'c' + str(c)}@{q}" for p, c, n, q in excluded))
    if unused:
        print(f"   이번 입력에 없어 건너뛴 제외 {len(unused)}개:", ", ".join(map(str, unused)))
    for (split, has_gold), st in sorted(stats.items()):
        label = f"{split} {'정답 있음' if has_gold else '정답 없음'}"
        print(f"[{label}] 공고 {st['postings']}건, v5 kept {st['kept']} (역량만 {st['competencyOnly']}), "
              f"필터로 뺌 {len(st['dropped'])}, 유형 바꿈 {st['typeChanged']}, 같은 기술 별칭 중복 {st['sameKeyTwice']}, "
              f"시드 요구 {st['inserted']}, A3 별칭으로 살림 {len(st['viaA3'])}, 정답에만 있음(놓침) {len(st['missed'])}")
        if st["dropped"]:
            print("   뺀 예:", ", ".join(st["dropped"][:12]))
        if st["viaA3"]:
            print("   A3 로 살림:", ", ".join(st["viaA3"]))
        if st["missed"]:
            print("   놓친 예:", ", ".join(st["missed"][:12]))


if __name__ == "__main__":
    main()
