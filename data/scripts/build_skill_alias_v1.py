"""기술 이름 정규화 배치 (A3). skill_alias 시드와 검수 목록을 만든다. 오프라인 규칙 기반이라 모델 호출이 없다.

입력
- data/eval/extract_tune/extract-v1~v4/<공고id>.json 의 kept 에 적힌 기술 이름 (조정용 TUNE 공고만 읽는다.
  평가용(EVAL) 공고의 추출 결과·본문은 읽지 않는다)
- data/seed/requirements_v1/seed_requirements_v1.sql 에 들어 있는 기술(skill) 이름 = 지금 DB 에 만들어지는 기술
- data/seed/skill_alias_v1/skill_alias_manual.csv 사람이 쓴 사전 (canonical, alias, AUTO|REVIEW, 이유)

규칙
1. 이름 열쇠(key): 유니코드 NFKC → 소문자 → 공백·점·하이픈·밑줄·슬래시 제거. 열쇠가 같은 이름은 같은 기술이다
   (Nest.js = NestJS, React Query = React-Query). 서버 ExtractValidator.containsName 과 AiJobMapper.findSkillIdByName
   의 뒤쪽 조회와 같은 규칙이다.
2. 열쇠가 다른 표기(약어·한글·.js 붙임)는 사전의 AUTO 만 확정한다. 애매한 것(REVIEW)과 이름이 비슷한 기술 쌍,
   기술 이름이 아닌 개념 이름은 확정하지 않고 skill_alias_review.csv 로 뺀다.
3. 이미 별개 기술로 들어 있는 중복(Go 와 Golang 등)은 시드 SQL 이 요구(posting_requirement)를 대표 기술로 옮기고
   중복 기술을 지운 뒤 별칭으로 남긴다. 같은 공고에 둘 다 있으면 대표 기술 쪽 요구만 남긴다.

출력
- data/seed/skill_alias_v1/seed_skill_alias_v1.sql  (docker-compose 05번. 여러 번 넣어도 같은 결과)
- data/seed/skill_alias_v1/skill_alias_review.csv   (사람이 정할 목록. decision 칸을 채운다)

실행: python data/scripts/build_skill_alias_v1.py [--self-test]   (저장소 루트에서)
"""
import csv
import difflib
import json
import re
import sqlite3
import sys
import unicodedata
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
EXTRACT_DIRS = [ROOT / f"data/eval/extract_tune/extract-v{v}" for v in range(1, 5)]
POSTINGS = ROOT / "data/seed/postings_v1/job_posting.csv"
REQ_SEED = ROOT / "data/seed/requirements_v1/seed_requirements_v1.sql"
OUT_DIR = ROOT / "data/seed/skill_alias_v1"
MANUAL = OUT_DIR / "skill_alias_manual.csv"
OUT_SQL = OUT_DIR / "seed_skill_alias_v1.sql"
OUT_REVIEW = OUT_DIR / "skill_alias_review.csv"

# 기술 이름이 아니라 개념·분야일 가능성이 큰 영문 이름 (프롬프트는 이런 이름을 skill 로 쓰지 말라고 한다)
CONCEPTS = {"ai", "llm", "rag", "api", "observability", "cloud native", "backend system", "data warehouse",
            "data governance", "data modeling", "data quality", "data analysis", "transaction", "vectordb",
            "rdbms", "aarrr", "mcp", "http", "http/api", "git flow", "webview"}
HANGUL = re.compile("[가-힣]")


def key(name):
    """같은 기술로 보는 이름 열쇠."""
    return re.sub(r"[\s.\-_/]", "", unicodedata.normalize("NFKC", name).lower())


def sql(value):
    return "'" + str(value).replace("\\", "\\\\").replace("'", "''") + "'"


def seed_skills():
    """지금 요구 시드가 만드는 기술 이름 목록."""
    text = REQ_SEED.read_text(encoding="utf-8")
    names = re.findall(r"INSERT INTO skill \(competency_id, name\) SELECT \d+, '((?:[^']|'')*)' FROM DUAL", text)
    return [n.replace("''", "'") for n in names]


def surface_counts():
    """조정용 추출 결과 kept 에 나온 기술 이름 → 횟수. 평가용 공고가 섞이면 멈춘다."""
    csv.field_size_limit(10_000_000)
    split = {int(r["id"]): r["eval_split"] for r in csv.DictReader(POSTINGS.open(encoding="utf-8"))}
    counts = Counter()
    for folder in EXTRACT_DIRS:
        for path in sorted(folder.glob("[0-9]*.json")):
            data = json.loads(path.read_text(encoding="utf-8"))
            if split.get(int(data["postingId"])) != "TUNE":
                sys.exit(f"{path} 는 조정용(TUNE) 공고가 아닙니다. 이 배치는 조정용 결과만 읽습니다")
            for item in data["kept"]:
                name = (item.get("skill") or "").strip()
                if name:
                    counts[name] += 1
    return counts


def load_manual():
    return [{k: (v or "").strip() for k, v in r.items()}
            for r in csv.DictReader(MANUAL.open(encoding="utf-8"))]


def build(skills, counts, manual):
    """(별칭 확정 목록, 합칠 중복 기술 목록, 검수 목록, 대표 기술이 시드에 없어 건너뛴 사전 줄 수)."""
    by_lower = {}
    for n in skills:
        by_lower.setdefault(n.lower(), n)
    canon_names = {r["canonical"].lower() for r in manual}

    # 1) 열쇠가 같은 이름끼리 묶어 대표를 고른다: 사전의 대표 이름 > 많이 쓰인 이름 > 이름순
    groups = {}
    for n in set(skills) | set(counts):
        groups.setdefault(key(n), set()).add(n)

    def pick(names):
        return sorted(names, key=lambda n: (n.lower() not in canon_names, -counts.get(n, 0), n))[0]

    decided = {}  # alias.lower() → dict(alias, canonical, reason, source)
    review = []
    for names in groups.values():
        if len({n.lower() for n in names}) < 2:
            continue
        in_seed = [n for n in names if n.lower() in by_lower]
        if not in_seed:  # DB 에 만들어지는 기술이 하나도 없으면 별칭을 붙일 곳이 없다
            continue
        head = by_lower[pick(in_seed).lower()]
        for n in sorted(names):
            if n.lower() != head.lower():
                decided[n.lower()] = dict(alias=n, canonical=head, reason="공백·점·하이픈·대소문자만 다른 표기",
                                          source="규칙")

    # 2) 사전: AUTO 는 확정, REVIEW 는 검수 목록. 대표 기술이 시드에 없으면 건너뛴다
    skipped = 0
    claims = {}  # alias.lower() → 사전 AUTO 가 가리키는 대표 기술들
    for r in manual:
        head = by_lower.get(r["canonical"].lower())
        if head is None:
            skipped += 1
            continue
        alias = r["alias"]
        if r["decision"] == "AUTO":
            claims.setdefault(alias.lower(), set()).add(head)
            decided.setdefault(alias.lower(), dict(alias=alias, canonical=head, reason=r["reason"], source="사전"))
        else:
            review.append(dict(kind="사전 애매", alias=alias, candidate=head, reason=r["reason"],
                               suggestion="별칭 후보"))

    # 3) 같은 별칭이 서로 다른 대표를 가리키면 확정하지 않고 검수로 뺀다. 대표와 같은 글자면 버린다
    for a, heads in claims.items():
        if len(heads) > 1 and a in decided:
            d = decided.pop(a)
            review.append(dict(kind="충돌", alias=d["alias"], candidate=" / ".join(sorted(heads)),
                               reason="같은 별칭이 여러 기술에 붙는다", suggestion="하나로 정하기"))
    decided = {a: d for a, d in decided.items() if a != d["canonical"].lower()}

    # 4) 별칭이 이미 다른 기술 이름이면 합친다 (요구를 옮기고 중복 기술을 지운다)
    #    다만 그 기술 자신이 다른 기술의 대표이면(체인) 합치지 않고 검수로 뺀다
    heads_lower = {d["canonical"].lower() for d in decided.values()}
    merges, aliases = [], []
    for a, d in decided.items():
        if a in heads_lower:
            review.append(dict(kind="충돌", alias=d["alias"], candidate=d["canonical"],
                               reason="별칭으로 쓰려는 이름이 다른 별칭의 대표 기술이다", suggestion="대표 정하기"))
        elif a in by_lower:
            merges.append(d)
        else:
            aliases.append(d)

    # 5) 이름이 비슷하지만 열쇠가 다른 기술 쌍은 합치지 않고 검수에 올린다
    linked = {frozenset((d["alias"].lower(), d["canonical"].lower())) for d in decided.values()}
    queued = {frozenset((r["alias"].lower(), r["candidate"].lower())) for r in review}
    names = sorted(set(skills), key=str.lower)
    for i, a in enumerate(names):
        for b in names[i + 1:]:
            ka, kb = key(a), key(b)
            pair = frozenset((a.lower(), b.lower()))
            if ka == kb or pair in linked or pair in queued:
                continue
            short, long_ = (ka, kb) if len(ka) <= len(kb) else (kb, ka)
            similar = difflib.SequenceMatcher(None, ka, kb).ratio() >= 0.88 or (
                len(short) >= 4 and long_.startswith(short) and not HANGUL.search(a + b))
            if similar:
                review.append(dict(kind="이름 비슷", alias=a, candidate=b,
                                   reason="이름이 비슷하다. 별개 기술일 가능성이 크다", suggestion="합치지 않기"))

    # 6) 기술 이름이 아닌 개념 이름
    for n in names:
        if HANGUL.search(n) or n.lower() in CONCEPTS:
            review.append(dict(kind="개념 이름", alias=n, candidate="",
                               reason="분야·개념 이름. skill 이 아니라 역량으로만 두는 것이 맞을 수 있다",
                               suggestion="skill 에서 빼기"))

    order = lambda d: (d["canonical"].lower(), d["alias"].lower())
    return sorted(aliases, key=order), sorted(merges, key=order), review, skipped


def render_sql(aliases, merges, with_header=True):
    lines = []
    if with_header:
        lines += [
            "-- 기술 이름 별칭(skill_alias) 시드. data/scripts/build_skill_alias_v1.py 가 생성한다. 직접 고치지 않는다.",
            "-- 사전: data/seed/skill_alias_v1/skill_alias_manual.csv. 애매한 항목은 skill_alias_review.csv 에 따로 있다.",
            "-- 요구 시드(requirements_v1) 뒤에 넣는다. 여러 번 넣어도 같은 결과다.",
            "SET NAMES utf8mb4;",
            "",
        ]
    if merges:
        lines.append("-- 같은 기술인데 따로 만들어진 중복 기술을 대표 기술로 합친다 (요구를 옮기고 중복 기술을 지운다)")
    for m in merges:
        dup, head = sql(m["alias"]), sql(m["canonical"])
        dup_id = f"(SELECT id FROM skill WHERE LOWER(name) = LOWER({dup}))"
        head_id = f"(SELECT id FROM skill WHERE LOWER(name) = LOWER({head}))"
        head_exists = f"EXISTS (SELECT 1 FROM skill WHERE LOWER(name) = LOWER({head}))"
        lines += [
            f"-- {m['alias']} -> {m['canonical']}",
            # 같은 공고에 대표 기술 요구가 이미 있으면 중복 기술 쪽 요구는 지운다 (MySQL 은 지우는 표를 바로 못 읽어 DISTINCT 로 한 겹 감싼다)
            f"DELETE FROM posting_requirement WHERE skill_id = {dup_id} AND {head_exists} "
            f"AND posting_id IN (SELECT posting_id FROM (SELECT DISTINCT posting_id FROM posting_requirement "
            f"WHERE skill_id = {head_id}) kept);",
            f"UPDATE posting_requirement SET skill_id = {head_id} WHERE skill_id = {dup_id} AND {head_exists};",
            f"UPDATE skill_alias SET skill_id = {head_id} WHERE skill_id = {dup_id} AND {head_exists};",
            # skill 을 지우면서 skill 을 읽으면 MySQL 이 막는다. DISTINCT 로 한 겹 감싸 임시 표로 읽는다
            f"DELETE FROM skill WHERE LOWER(name) = LOWER({dup}) AND EXISTS "
            f"(SELECT 1 FROM (SELECT DISTINCT id FROM skill WHERE LOWER(name) = LOWER({head})) kept_skill);",
        ]
    lines += ["", "-- 별칭 (대표 기술이 없거나, 같은 글자의 기술·별칭이 이미 있으면 건너뛴다)"]
    for d in sorted(aliases + merges, key=lambda d: (d["canonical"].lower(), d["alias"].lower())):
        a, c = sql(d["alias"]), sql(d["canonical"])
        lines.append(
            f"INSERT INTO skill_alias (skill_id, alias) SELECT s.id, {a} FROM skill s WHERE LOWER(s.name) = LOWER({c}) "
            f"AND NOT EXISTS (SELECT 1 FROM skill x WHERE LOWER(x.name) = LOWER({a})) "
            f"AND NOT EXISTS (SELECT 1 FROM skill_alias y WHERE LOWER(y.alias) = LOWER({a}));")
    return "\n".join(lines) + "\n"


def write_review(review):
    review = sorted(review, key=lambda r: (r["kind"], r["candidate"].lower(), r["alias"].lower()))
    with OUT_REVIEW.open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["kind", "alias", "candidate_skill", "reason", "suggestion", "decision"])
        for r in review:
            w.writerow([r["kind"], r["alias"], r["candidate"], r["reason"], r["suggestion"], ""])


def run_all():
    skills, counts, manual = seed_skills(), surface_counts(), load_manual()
    aliases, merges, review, skipped = build(skills, counts, manual)
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    OUT_SQL.write_text(render_sql(aliases, merges), encoding="utf-8", newline="\n")
    write_review(review)
    return skills, aliases, merges, review, skipped


def self_test():
    # 이름 열쇠
    assert key("Nest.js") == key("NestJS") == key("nest js") == "nestjs"
    assert key("React-Query") == key("React Query")
    assert key("vanilla-extract") == key("Vanilla Extract")
    assert key("Java") != key("JavaScript") and key("Go") != key("Golang") and key("C++") != key("C")
    assert key("ＡＷＳ") == "aws"  # 전각
    # 실제 입력으로 만든 결과
    skills, aliases, merges, review, skipped = run_all()
    names = {n.lower() for n in skills}
    all_alias = aliases + merges
    low = [d["alias"].lower() for d in all_alias]
    assert len(low) == len(set(low)), "별칭이 겹친다"
    assert all(d["canonical"].lower() in names for d in all_alias), "대표 기술이 시드에 없다"
    assert not any(d["alias"].lower() == d["canonical"].lower() for d in all_alias)
    assert any(d["alias"] == "Golang" and d["canonical"] == "Go" for d in all_alias)
    assert not ({d["canonical"].lower() for d in all_alias} & set(low)), "대표 기술이 다른 기술의 별칭이 됐다"
    # 사전의 REVIEW 는 확정 목록에 들어가지 않는다
    reviewed = {r["alias"].lower() for r in load_manual() if r["decision"] == "REVIEW"}
    assert not (reviewed & set(low)), "검수 대상이 자동 확정됐다"
    # SQL 을 작은 sqlite DB 에 두 번 넣어 합치기·별칭·되풀이 안전을 본다
    db = sqlite3.connect(":memory:")
    db.executescript("""
        CREATE TABLE skill (id INTEGER PRIMARY KEY AUTOINCREMENT, competency_id INT, name TEXT UNIQUE COLLATE NOCASE);
        CREATE TABLE skill_alias (id INTEGER PRIMARY KEY AUTOINCREMENT, skill_id INT, alias TEXT UNIQUE COLLATE NOCASE);
        CREATE TABLE posting_requirement (id INTEGER PRIMARY KEY AUTOINCREMENT, posting_id INT, competency_id INT, skill_id INT);
    """)
    for n in skills:
        db.execute("INSERT INTO skill (competency_id, name) VALUES (1, ?)", (n,))

    def sid(n):
        row = db.execute("SELECT id FROM skill WHERE LOWER(name) = LOWER(?)", (n,)).fetchone()
        return row[0] if row else None

    merged = [(m["alias"], m["canonical"]) for m in merges]
    assert merged, "합칠 중복 기술이 하나도 없다"
    dup, head = merged[0]
    db.executemany("INSERT INTO posting_requirement (posting_id, skill_id) VALUES (?, ?)",
                   [(1, sid(dup)), (2, sid(dup)), (2, sid(head))])
    body = render_sql(aliases, merges, with_header=False)
    for _ in range(2):
        db.executescript(body)
    assert sid(dup) is None, "중복 기술이 남았다"
    rows = db.execute("SELECT posting_id, skill_id FROM posting_requirement ORDER BY posting_id, id").fetchall()
    assert rows == [(1, sid(head)), (2, sid(head))], rows
    count = db.execute("SELECT COUNT(*) FROM skill_alias").fetchone()[0]
    assert count == len(all_alias), (count, len(all_alias))
    db.close()
    print(f"self-test 통과: 별칭 {count}개, 그중 합친 중복 기술 {len(merges)}개, 검수 {len(review)}건")


def main():
    if "--self-test" in sys.argv[1:]:
        self_test()
        return
    skills, aliases, merges, review, skipped = run_all()
    kinds = Counter(r["kind"] for r in review)
    print(f"기술 {len(skills)}개 → 별칭 {len(aliases) + len(merges)}개 (그중 중복 기술을 합친 것 {len(merges)}개), "
          f"검수 {len(review)}건 {dict(kinds)}, 시드에 없어 건너뛴 사전 줄 {skipped}")
    print(f"→ {OUT_SQL.relative_to(ROOT)}, {OUT_REVIEW.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
