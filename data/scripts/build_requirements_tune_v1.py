"""조정용(TUNE) 공고 20건의 요구 역량·기술 시드를 만든다.

입력: data/eval/extract_tune/extract-v4/<공고id>.json 의 kept (프롬프트 조정 때 실제 AI 추출 결과,
      서버 검사기와 인용 위치 검사를 통과한 항목)
      data/seed/postings_v1/job_posting.csv (공고 본문·평가 구분)
출력: data/seed/requirements_v1/seed_requirements_v1.sql

규칙은 서버 AiJobRunner.saveRequirements 와 같다.
- 기술 이름은 대소문자 무시로 찾고, 없으면 그 항목의 역량 아래 새 기술로 만든다.
- 기술이 있으면 competency_id 는 비우고, 없으면 역량만 둔다.
- 한 공고 안에서 같은 기술(없으면 같은 역량)은 처음 것만 넣는다.
다른 점: 검수 상태를 APPROVED 로 넣는다 (시연용 시드. 항목마다 사람이 승인한 것은 아니다).

평가용(EVAL) 공고는 정답을 만들기 전에는 보지 않으므로, 기본 실행에서는 입력에 섞이면 멈춘다.
평가가 끝난 뒤 --with-eval 을 주면 data/eval/extract_eval/extract-v4 (평가용 추출 결과)도 넣는다.
이때 정답(labels.csv)에 평가용 20건이 모두 있어야 한다 (정답 확정 전에 결과를 시드로 보는 일을 막는다).
다시 실행해도 같은 결과가 나오고, SQL 도 여러 번 넣어도 중복되지 않게 만든다.

실행: python data/scripts/build_requirements_tune_v1.py [--with-eval]   (저장소 루트에서)
"""
import csv
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "data/eval/extract_tune/extract-v4"
SRC_EVAL = ROOT / "data/eval/extract_eval/extract-v4"
GOLD = ROOT / "data/eval/extract_gold/labels.csv"
POSTINGS = ROOT / "data/seed/postings_v1/job_posting.csv"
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


def inputs(postings, with_eval):
    """[(json 경로, 허용 구분)]. 평가용은 정답이 20건 모두 확정됐을 때만."""
    sources = [(SRC, "TUNE")]
    if with_eval:
        eval_ids = {pid for pid, r in postings.items() if r["eval_split"] == "EVAL"}
        labeled = {int(r["posting_id"]) for r in csv.DictReader(GOLD.open(encoding="utf-8"))} if GOLD.exists() else set()
        if not eval_ids <= labeled:
            sys.exit(f"평가용 정답이 아직 다 없습니다 (빠진 공고 {sorted(eval_ids - labeled)}). 평가가 끝난 뒤 --with-eval")
        sources.append((SRC_EVAL, "EVAL"))
    files = []
    for folder, split in sources:
        found = sorted((p for p in folder.glob("*.json") if p.stem.isdigit()), key=lambda p: int(p.stem))
        if not found:
            sys.exit(f"입력이 없습니다: {folder}")
        files += [(p, split) for p in found]
    return files


def main():
    csv.field_size_limit(10_000_000)
    postings = {int(r["id"]): r for r in csv.DictReader(POSTINGS.open(encoding="utf-8"))}
    with_eval = "--with-eval" in sys.argv[1:]
    files = inputs(postings, with_eval)

    skills = {}  # 소문자 이름 → (이름, 역량 id). 처음 나온 이름·역량을 쓴다 (서버가 처음 만든 것과 같음)
    rows = []  # (공고 id, 역량 id 또는 None, 기술 이름 또는 None, 유형, 인용, 시작, 끝)
    for path, split in files:
        result = json.loads(path.read_text(encoding="utf-8"))
        posting_id = int(result["postingId"])
        posting = postings.get(posting_id)
        if posting is None:
            sys.exit(f"공고 {posting_id} 가 공고 시드에 없습니다")
        if posting["eval_split"] != split:
            sys.exit(f"공고 {posting_id} 는 {posting['eval_split']} 입니다. 이 폴더에는 {split} 만 넣습니다")
        seen = set()
        for item in result["kept"]:
            competency_id = int(item["competencyId"])
            name = (item.get("skill") or "").strip() or None
            if item["requirementType"] not in TYPES:
                sys.exit(f"공고 {posting_id}: 알 수 없는 유형 {item['requirementType']}")
            if utf16_slice(posting["body"], item["quoteStart"], item["quoteEnd"]) != item["quote"]:
                sys.exit(f"공고 {posting_id}: 인용 위치가 본문과 다릅니다 ({item['quote'][:30]})")
            if name is not None:
                skills.setdefault(name.lower(), (name, competency_id))
                key = "s:" + name.lower()
            else:
                key = f"c:{competency_id}"
            if key in seen:
                continue
            seen.add(key)
            rows.append((posting_id, None if name else competency_id, name, item["requirementType"],
                         item["quote"], item["quoteStart"], item["quoteEnd"]))

    lines = [
        f"-- {'조정용·평가용 공고 40건' if with_eval else '조정용(TUNE) 공고 20건'}의 요구 역량·기술 시드."
        " data/scripts/build_requirements_tune_v1.py 가 생성한다. 직접 고치지 않는다.",
        "-- 출처: data/eval/extract_tune/extract-v4" + (" · data/eval/extract_eval/extract-v4" if with_eval else "")
        + " (프롬프트 extract-v4, gpt-4o-mini 실제 추출 중 검사 통과 항목).",
        "-- 검수 상태는 APPROVED 지만 항목마다 사람이 승인한 것은 아니다 (시연용)."
        + ("" if with_eval else " 평가용(EVAL) 20건은 평가 뒤 --with-eval 로 추가한다."),
        "-- 여러 번 넣어도 중복되지 않는다. 공고 시드(postings_v1)와 역량 사전 시드 뒤에 넣는다.",
        "SET NAMES utf8mb4;",
        "",
        "-- 기술 (이름이 이미 있으면 건너뛴다. 이름 비교는 대소문자 무시)",
    ]
    for name, competency_id in sorted(skills.values(), key=lambda s: s[0].lower()):
        lines.append(f"INSERT INTO skill (competency_id, name) SELECT {competency_id}, {sql(name)} FROM DUAL "
                     f"WHERE NOT EXISTS (SELECT 1 FROM skill WHERE LOWER(name) = LOWER({sql(name)}));")
    lines += ["", "-- 요구 역량 (같은 공고에 같은 기술·역량 요구가 이미 있으면 건너뛴다)"]
    for posting_id, competency_id, name, rtype, quote, start, end in rows:
        skill_id = "NULL" if name is None else f"(SELECT id FROM skill WHERE LOWER(name) = LOWER({sql(name)}))"
        same = (f"pr.skill_id = {skill_id}" if name is not None
                else f"pr.skill_id IS NULL AND pr.competency_id = {competency_id}")
        lines.append(
            "INSERT INTO posting_requirement (posting_id, competency_id, skill_id, requirement_type, quote, "
            "quote_start, quote_end, extracted_by, review_status) "
            f"SELECT {posting_id}, {sql(competency_id)}, {skill_id}, {sql(rtype)}, {sql(quote)}, {start}, {end}, "
            "'AI', 'APPROVED' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM posting_requirement pr "
            f"WHERE pr.posting_id = {posting_id} AND {same});")
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text("\n".join(lines) + "\n", encoding="utf-8", newline="\n")
    print(f"공고 {len(files)}건, 기술 {len(skills)}개, 요구 {len(rows)}개 → {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
