"""기술 이름 정규화 배치 (A3). skill_alias 시드와 검수 목록을 만든다. 오프라인 규칙 기반이라 모델 호출이 없다.

입력
- data/eval/extract_tune/extract-v1~v4/<공고id>.json 의 kept 에 적힌 기술 이름 (조정용 TUNE 공고만 읽는다.
  평가용(EVAL) 공고의 추출 결과·본문은 읽지 않는다)
- data/seed/requirements_v1/seed_requirements_v1.sql 에 들어 있는 기술(skill) 이름 = 지금 DB 에 만들어지는 기술
- data/seed/skill_alias_v1/skill_alias_manual.csv 사람이 쓴 사전 (canonical, alias, AUTO|REVIEW, 이유)
- data/seed/skill_alias_v1/skill_extra.csv 요구 시드에 없지만 별칭을 붙일 대표 기술 (skill, competency_id, 이유).
  사전의 대표 기술이 요구 시드에 없으면 그 줄을 건너뛰는데, 여기 적은 기술은 시드에 있는 것처럼 다룬다

규칙
1. 이름 열쇠(key): 유니코드 NFKC → 소문자 → 공백·점·하이픈·밑줄·슬래시 제거. 열쇠가 같은 이름은 같은 기술이다
   (Nest.js = NestJS, React Query = React-Query). 서버 ExtractValidator.containsName 과 AiJobMapper.findSkillIdByName
   의 뒤쪽 조회와 같은 규칙이다.
2. 열쇠가 다른 표기(약어·한글·.js 붙임)는 사전의 AUTO 만 확정한다. 애매한 것(REVIEW)과 이름이 비슷한 기술 쌍,
   기술 이름이 아닌 개념 이름은 확정하지 않고 skill_alias_review.csv 로 뺀다.
3. 이미 별개 기술로 들어 있는 중복(Go 와 Golang 등)은 시드 SQL 이 요구(posting_requirement)를 대표 기술로 옮기고
   중복 기술을 지운 뒤 별칭으로 남긴다. 같은 공고에 둘 다 있으면 검수 상태로 한 줄만 남긴다:
   확정(APPROVED·EDITED·사람 입력) > 검수 대기 > 제외(EXCLUDED), 같으면 REQUIRED > PREFERRED > 그 밖, 그래도 같으면
   대표 기술 줄. 확정 조건은 PostingMapper.xml 의 confirmed 와 같다.
4. 요구 시드에 없던 대표 기술(skill_extra.csv)은 이미 운영 DB 에서 서버가 Vue.js·Vue3·웹소켓 같은 표기 그대로 따로 만들었을 수
   있다. 대표 기술을 넣은 직후, 이름 열쇠가 대표 이름이나 그 별칭 중 하나와 같은 기존 기술을 대표 기술로 합친다
   (공고별 한 줄만 남기는 점수는 3번과 같다). 그래야 별칭이 붙은 뒤에도 findSkillIdByName 이 한 기술로 모인다.
5. 검수 목록을 다시 만들 때 기존 파일에 사람이 채운 decision(과 그 밖에 덧붙인 칸)은 항목 키로 보존한다.
   입력에서 사라진 항목의 판정은 지우지 않고 경고와 함께 목록 끝에 남긴다.

출력
- data/seed/skill_alias_v1/seed_skill_alias_v1.sql  (docker-compose 05번. 여러 번 넣어도 같은 결과.
  skill_extra.csv 의 기술을 먼저 넣고(이미 있으면 건너뜀) 그 기술의 표기 변형 기술을 합친 뒤, 중복 기술 합치기, 별칭 순서다)
- data/seed/skill_alias_v1/skill_alias_review.csv   (사람이 정할 목록. decision 칸을 채운다. 다시 만들어도 채운 칸은 남는다)

실행: python data/scripts/build_skill_alias_v1.py [--self-test]   (저장소 루트에서. --self-test 는 임시 폴더에만 쓴다)
"""
import csv
import difflib
import json
import re
import sqlite3
import sys
import tempfile
import unicodedata
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
EXTRACT_DIRS = [ROOT / f"data/eval/extract_tune/extract-v{v}" for v in range(1, 5)]
POSTINGS = ROOT / "data/seed/postings_v1/job_posting.csv"
REQ_SEED = ROOT / "data/seed/requirements_v1/seed_requirements_v1.sql"
OUT_DIR = ROOT / "data/seed/skill_alias_v1"
MANUAL = OUT_DIR / "skill_alias_manual.csv"
EXTRA = OUT_DIR / "skill_extra.csv"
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


# 같은 공고의 두 요구 줄 중 남길 줄을 고르는 점수 (클수록 남긴다). 확정 조건은 PostingMapper.xml 의 confirmed 와 같다.
# 확정(APPROVED·EDITED, 사람이 넣고 검수 전) 3 > 검수 대기 2 > 제외(EXCLUDED) 1, 그다음 요구 유형 REQUIRED > PREFERRED > 그 밖
REQ_SCORE = ("(CASE WHEN {a}.review_status IN ('APPROVED', 'EDITED') "
             "OR ({a}.extracted_by = 'HUMAN' AND {a}.review_status IS NULL) THEN 3 "
             "WHEN {a}.review_status = 'EXCLUDED' THEN 1 ELSE 2 END) * 10 + "
             "(CASE {a}.requirement_type WHEN 'REQUIRED' THEN 3 WHEN 'PREFERRED' THEN 2 ELSE 1 END)")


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


def load_extra(skills):
    """skill_extra.csv → [{skill, competency_id, reason}]. 요구 시드에 이미 있는 기술은 경고하고 뺀다."""
    have = {n.lower() for n in skills}
    out, seen = [], set()
    for r in csv.DictReader(EXTRA.open(encoding="utf-8")):
        name = (r["skill"] or "").strip()
        if not name or name.lower() in seen:
            sys.exit(f"{EXTRA.name}: 기술 이름이 비었거나 겹칩니다: {name!r}")
        seen.add(name.lower())
        if name.lower() in have:
            print(f"경고: {name} 은 요구 시드에 이미 있어 {EXTRA.name} 에서 뺍니다", file=sys.stderr)
            continue
        out.append(dict(skill=name, competency_id=int(r["competency_id"]), reason=(r["reason"] or "").strip()))
    return out


def build(skills, counts, manual):
    """(별칭 확정 목록, 합칠 중복 기술 목록, 검수 목록, 대표 기술이 시드에 없어 건너뛴 사전 줄 수).
    skills 에는 요구 시드 기술에 skill_extra.csv 의 기술을 더한 목록을 넘긴다."""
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


def name_key_sql(col):
    """key() 와 같은 규칙을 MySQL·sqlite 에서 계산하는 식 (AiJobMapper.findSkillIdByName 의 세 번째 조회와 같다)."""
    return f"LOWER(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE({col}, ' ', ''), '.', ''), '-', ''), '_', ''), '/', ''))"


def render_extra(e, aliases):
    """대표 기술 하나를 넣는 문장들: 만들기 → 역량 맞추기 → 이미 따로 만들어진 표기 변형 기술 합치기.
    aliases 는 이 대표 기술에 붙는 사전 별칭 목록이다. 변형 기술 = 이름 열쇠가 대표 이름이나 별칭 중 하나와 같고
    글자(대소문자 무시)는 다른 기존 기술(Vue.js, Vue 3, OAuth2, 웹소켓 등). 새 DB 에는 없어 모두 아무 일도 하지 않는다."""
    n = sql(e["skill"])
    keys = ", ".join(sql(k) for k in sorted({key(e["skill"])} | {key(d["alias"]) for d in aliases}))
    comp = e["competency_id"]
    head_exists = f"EXISTS (SELECT 1 FROM skill WHERE LOWER(name) = LOWER({n}))"
    head_id = f"(SELECT id FROM skill WHERE LOWER(name) = LOWER({n}))"
    is_variant = lambda col, name: f"{name_key_sql(col)} IN ({keys}) AND LOWER({name}) <> LOWER({n})"
    variant_ids = f"(SELECT v.id FROM skill v WHERE {is_variant('v.name', 'v.name')})"
    score = REQ_SCORE.format(a="r")
    return [
        f"-- {e['skill']}",
        f"INSERT INTO skill (competency_id, name) SELECT {comp}, {n} FROM DUAL "
        f"WHERE NOT EXISTS (SELECT 1 FROM skill WHERE LOWER(name) = LOWER({n})) "
        f"AND NOT EXISTS (SELECT 1 FROM skill_alias WHERE LOWER(alias) = LOWER({n}));",
        # 이미 있던 대표 기술의 역량이 다르면 맞춘다 (새 DB 와 같은 결과)
        f"UPDATE skill SET competency_id = {comp} WHERE LOWER(name) = LOWER({n}) AND competency_id <> {comp};",
        # 같은 공고에 대표·변형 줄이 둘 이상이면 한 줄만 남긴다: 점수가 높은 줄, 같으면 대표 줄, 그래도 같으면 id 가 작은 줄.
        # 기술이 하나뿐인 공고는 건드리지 않는다(DISTINCT 는 윈도 함수에 쓸 수 없어 MIN·MAX 로 비교). 지우는 표를 읽으므로
        # 윈도 함수가 든 임시 표로 한 겹 감싼다 (MySQL ERROR 1093)
        f"DELETE FROM posting_requirement WHERE id IN (SELECT id FROM ("
        f"SELECT r.id AS id, ROW_NUMBER() OVER (PARTITION BY r.posting_id ORDER BY ({score}) DESC, "
        f"CASE WHEN r.skill_id = {head_id} THEN 0 ELSE 1 END, r.id) AS rn, "
        f"MIN(r.skill_id) OVER (PARTITION BY r.posting_id) AS lo, MAX(r.skill_id) OVER (PARTITION BY r.posting_id) AS hi "
        f"FROM posting_requirement r WHERE {head_exists} AND (r.skill_id = {head_id} OR r.skill_id IN {variant_ids})"
        f") ranked WHERE lo <> hi AND rn > 1);",
        f"UPDATE posting_requirement SET skill_id = {head_id} WHERE {head_exists} AND skill_id IN {variant_ids};",
        f"UPDATE skill_alias SET skill_id = {head_id} WHERE {head_exists} AND skill_id IN {variant_ids};",
        # skill 을 지우면서 skill 을 읽으면 MySQL 이 막는다. DISTINCT 로 한 겹 감싸 임시 표로 읽는다
        f"DELETE FROM skill WHERE {is_variant('name', 'name')} AND EXISTS "
        f"(SELECT 1 FROM (SELECT DISTINCT id FROM skill WHERE LOWER(name) = LOWER({n})) kept_skill);",
    ]


def render_alias(d):
    a, c = sql(d["alias"]), sql(d["canonical"])
    return (f"INSERT INTO skill_alias (skill_id, alias) SELECT s.id, {a} FROM skill s WHERE LOWER(s.name) = LOWER({c}) "
            f"AND NOT EXISTS (SELECT 1 FROM skill x WHERE LOWER(x.name) = LOWER({a})) "
            f"AND NOT EXISTS (SELECT 1 FROM skill_alias y WHERE LOWER(y.alias) = LOWER({a}));")


def render_sql(aliases, merges, with_header=True, extra=()):
    lines = []
    if with_header:
        lines += [
            "-- 기술 이름 별칭(skill_alias) 시드. data/scripts/build_skill_alias_v1.py 가 생성한다. 직접 고치지 않는다.",
            "-- 사전: data/seed/skill_alias_v1/skill_alias_manual.csv. 애매한 항목은 skill_alias_review.csv 에 따로 있다.",
            "-- 요구 시드(requirements_v1) 뒤에 넣는다. 여러 번 넣어도 같은 결과다.",
            "-- 요구 시드에 없는 대표 기술(skill_extra.csv)은 먼저 만든다. 같은 이름의 기술·별칭이 이미 있으면 만들지 않는다.",
            "-- 이미 운영 DB 에 Vue.js·웹소켓 같은 표기로 따로 만들어진 기술은 대표 기술로 합친다(새 DB 에서는 아무 일도 하지 않는다).",
            "SET NAMES utf8mb4;",
            "",
        ]
    if extra:
        lines.append("-- 요구 시드에 없는 대표 기술: 만들고(같은 이름의 기술·별칭이 있으면 건너뜀) 따로 만들어진 표기 변형 기술을 합친다")
    all_alias = aliases + merges
    for e in extra:
        lines += render_extra(e, [d for d in all_alias if d["canonical"].lower() == e["skill"].lower()])
    if extra:
        lines.append("")
    if merges:
        lines.append("-- 같은 기술인데 따로 만들어진 중복 기술을 대표 기술로 합친다 (요구를 옮기고 중복 기술을 지운다)")
    for m in merges:
        dup, head = sql(m["alias"]), sql(m["canonical"])
        dup_id = f"(SELECT id FROM skill WHERE LOWER(name) = LOWER({dup}))"
        head_id = f"(SELECT id FROM skill WHERE LOWER(name) = LOWER({head}))"
        head_exists = f"EXISTS (SELECT 1 FROM skill WHERE LOWER(name) = LOWER({head}))"
        # 같은 공고에 두 줄이 다 있을 때 남길 줄: 점수가 높은 쪽, 같으면 대표 기술 줄. 중복 쪽이 이기면 대표 줄을 지우고
        # 아래 UPDATE 가 중복 줄을 대표 기술로 옮긴다. 지우는 표를 서브쿼리로 읽으면 MySQL 이 막으므로 (ERROR 1093)
        # DISTINCT 로 한 겹 감싸 임시 표로 읽는다
        lines += [
            f"-- {m['alias']} -> {m['canonical']}",
            f"DELETE FROM posting_requirement WHERE skill_id = {head_id} "
            f"AND posting_id IN (SELECT posting_id FROM (SELECT DISTINCT d.posting_id FROM posting_requirement d "
            f"WHERE d.skill_id = {dup_id} AND {REQ_SCORE.format(a='d')} > "
            f"(SELECT MAX({REQ_SCORE.format(a='h')}) FROM posting_requirement h "
            f"WHERE h.skill_id = {head_id} AND h.posting_id = d.posting_id)) dup_wins);",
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
        lines.append(render_alias(d))
    return "\n".join(lines) + "\n"


REVIEW_BASE = ["kind", "alias", "candidate_skill", "reason", "suggestion", "decision"]


def review_key(kind, alias, candidate):
    return (kind, alias.lower(), (candidate or "").lower())


def read_review(path):
    """기존 검수 목록 → (열 이름, {항목 키: 줄}). 파일이 없으면 비어 있다."""
    if not path.exists():
        return [], {}
    with path.open(encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        rows = {review_key(r.get("kind", ""), r.get("alias", ""), r.get("candidate_skill", "")): r for r in reader}
        return list(reader.fieldnames or []), rows


def write_review(review, path=None):
    """검수 목록을 쓴다. 기존 파일의 decision 과 덧붙인 칸은 항목 키로 보존하고, 사라진 항목의 판정은 경고와 함께 남긴다."""
    path = path or OUT_REVIEW
    old_fields, old = read_review(path)
    extra = [c for c in old_fields if c not in REVIEW_BASE]
    fields = REVIEW_BASE + extra
    keep = REVIEW_BASE[5:] + extra  # decision 과 덧붙인 칸
    review = sorted(review, key=lambda r: (r["kind"], r["candidate"].lower(), r["alias"].lower()))
    seen, out = set(), []
    for r in review:
        k = review_key(r["kind"], r["alias"], r["candidate"])
        seen.add(k)
        prev = old.get(k, {})
        out.append([r["kind"], r["alias"], r["candidate"], r["reason"], r["suggestion"]]
                   + [(prev.get(c) or "") for c in keep])
    for k, prev in old.items():
        if k in seen or not any((prev.get(c) or "").strip() for c in keep):
            continue
        print(f"경고: 입력에서 사라진 항목의 판정을 목록 끝에 남깁니다: {prev.get('kind')} / {prev.get('alias')} / "
              f"{prev.get('candidate_skill')} → {prev.get('decision')}", file=sys.stderr)
        reason = prev.get("reason") or ""
        if not reason.startswith(GONE):
            reason = GONE + reason
        out.append([prev.get("kind", ""), prev.get("alias", ""), prev.get("candidate_skill", ""), reason,
                    prev.get("suggestion", "")] + [(prev.get(c) or "") for c in keep])
    with path.open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(fields)
        w.writerows(out)


GONE = "[입력에서 사라짐] "


def run_all(out_dir=OUT_DIR):
    skills, counts, manual = seed_skills(), surface_counts(), load_manual()
    extra = load_extra(skills)
    aliases, merges, review, skipped = build(skills + [e["skill"] for e in extra], counts, manual)
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / OUT_SQL.name).write_text(render_sql(aliases, merges, extra=extra), encoding="utf-8", newline="\n")
    write_review(review, out_dir / OUT_REVIEW.name)
    return skills, aliases, merges, review, skipped, extra


def self_test():
    # 이름 열쇠
    assert key("Nest.js") == key("NestJS") == key("nest js") == "nestjs"
    assert key("React-Query") == key("React Query")
    assert key("vanilla-extract") == key("Vanilla Extract")
    assert key("Java") != key("JavaScript") and key("Go") != key("Golang") and key("C++") != key("C")
    assert key("ＡＷＳ") == "aws"  # 전각
    repo_before = [p.read_bytes() if p.exists() else None for p in (OUT_SQL, OUT_REVIEW)]
    with tempfile.TemporaryDirectory() as tmp:  # 저장소 파일은 건드리지 않고 임시 폴더에만 쓴다
        tmp = Path(tmp)
        _self_test(tmp)
    assert repo_before == [p.read_bytes() if p.exists() else None for p in (OUT_SQL, OUT_REVIEW)], \
        "self-test 가 저장소 출력 파일을 바꿨다"


def _self_test(tmp):
    # 실제 입력으로 만든 결과
    skills, aliases, merges, review, skipped, extra = run_all(tmp)
    names = {n.lower() for n in skills} | {e["skill"].lower() for e in extra}
    all_alias = aliases + merges
    low = [d["alias"].lower() for d in all_alias]
    assert len(low) == len(set(low)), "별칭이 겹친다"
    assert all(d["canonical"].lower() in names for d in all_alias), "대표 기술이 시드에 없다"
    assert not any(d["alias"].lower() == d["canonical"].lower() for d in all_alias)
    assert any(d["alias"] == "Golang" and d["canonical"] == "Go" for d in all_alias)
    assert extra, "추가 대표 기술이 하나도 없다"
    assert not any(d["alias"].lower() == "angularjs" for d in all_alias), "AngularJS 가 별칭이 됐다 (검수 판정: 별개 기술)"
    for e in extra:
        assert any(d["canonical"] == e["skill"] for d in all_alias), f"{e['skill']} 에 붙은 별칭이 없다"
    assert not ({d["canonical"].lower() for d in all_alias} & set(low)), "대표 기술이 다른 기술의 별칭이 됐다"
    # 사전의 REVIEW 는 확정 목록에 들어가지 않는다
    reviewed = {r["alias"].lower() for r in load_manual() if r["decision"] == "REVIEW"}
    assert not (reviewed & set(low)), "검수 대상이 자동 확정됐다"

    # 검수 목록 다시 만들기: 사람이 채운 decision·메모는 남고, 사라진 항목의 판정은 경고와 함께 남는다
    review_path = tmp / OUT_REVIEW.name
    with review_path.open(encoding="utf-8-sig", newline="") as f:
        rows = list(csv.DictReader(f))
    assert len(rows) == len(review) and all(r["decision"] == "" for r in rows)
    rows[0]["decision"] = "KEEP"
    rows[1]["decision"] = "MERGE"
    for r in rows:
        r["note"] = ""
    rows[1]["note"] = "메모"
    rows.append(dict(kind="이름 비슷", alias="NoLongerThere", candidate_skill="Gone", reason="r", suggestion="s",
                     decision="MERGE", note=""))
    with review_path.open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()), lineterminator="\n")
        w.writeheader()
        w.writerows(rows)
    import contextlib
    import io
    err = io.StringIO()
    with contextlib.redirect_stderr(err):
        run_all(tmp)
        run_all(tmp)  # 두 번 돌려도 같다
    assert "NoLongerThere" in err.getvalue(), "사라진 항목 경고가 없다"
    with review_path.open(encoding="utf-8-sig", newline="") as f:
        again = list(csv.DictReader(f))
    by_key = {review_key(r["kind"], r["alias"], r["candidate_skill"]): r for r in again}
    for r in rows[:2]:
        got = by_key[review_key(r["kind"], r["alias"], r["candidate_skill"])]
        assert got["decision"] == r["decision"] and got["note"] == r["note"], "decision 보존 실패"
    gone = by_key[review_key("이름 비슷", "NoLongerThere", "Gone")]
    assert gone["decision"] == "MERGE" and gone["reason"].startswith(GONE)
    assert len(again) == len(review) + 1
    assert sum(1 for r in again if r["decision"]) == 3

    # SQL 을 작은 sqlite DB 에 두 번 넣어 합치기·별칭·되풀이 안전을 본다
    db = sqlite3.connect(":memory:")
    db.executescript("""
        CREATE TABLE skill (id INTEGER PRIMARY KEY AUTOINCREMENT, competency_id INT, name TEXT UNIQUE COLLATE NOCASE);
        CREATE TABLE skill_alias (id INTEGER PRIMARY KEY AUTOINCREMENT, skill_id INT, alias TEXT UNIQUE COLLATE NOCASE);
        CREATE TABLE posting_requirement (id INTEGER PRIMARY KEY, posting_id INT, competency_id INT, skill_id INT,
            requirement_type TEXT, extracted_by TEXT, review_status TEXT);
    """)
    for n in skills:
        db.execute("INSERT INTO skill (competency_id, name) VALUES (1, ?)", (n,))

    def sid(n):
        row = db.execute("SELECT id FROM skill WHERE LOWER(name) = LOWER(?)", (n,)).fetchone()
        return row[0] if row else None

    merged = [(m["alias"], m["canonical"]) for m in merges]
    assert merged, "합칠 중복 기술이 하나도 없다"
    dup, head = merged[0]
    d, h = sid(dup), sid(head)
    # (id, 공고, 기술, 유형, 추출 주체, 검수 상태)
    reqs = [
        (1, 1, d, "REQUIRED", "AI", "PENDING"),        # 공고 1: 중복 줄만 → 대표로 옮긴다
        (2, 2, d, "REQUIRED", "AI", "PENDING"),        # 공고 2: 둘 다 대기, 유형도 같다 → 대표 줄
        (3, 2, h, "REQUIRED", "AI", "PENDING"),
        (4, 3, h, "REQUIRED", "AI", "EXCLUDED"),       # 공고 3: 대표 제외·중복 승인 → 중복(승인) 줄이 대표로 남는다
        (5, 3, d, "PREFERRED", "AI", "APPROVED"),
        (6, 4, h, "PREFERRED", "AI", "APPROVED"),      # 공고 4: 둘 다 확정 → 높은 유형(중복 REQUIRED)
        (7, 4, d, "REQUIRED", "AI", "EDITED"),
        (8, 5, h, "PREFERRED", "AI", "APPROVED"),      # 공고 5: 대표 승인·중복 제외 → 대표 줄
        (9, 5, d, "REQUIRED", "AI", "EXCLUDED"),
        (10, 6, h, "REQUIRED", "AI", "EXCLUDED"),      # 공고 6: 대표 제외·중복 대기 → 중복(대기) 줄
        (11, 6, d, "PREFERRED", "AI", "PENDING"),
        (12, 7, h, "REQUIRED", "AI", "PENDING"),       # 공고 7: 대표 대기·중복 사람 입력(검수 전) → 중복 줄
        (13, 7, d, "PREFERRED", "HUMAN", None),
        (14, 8, h, "REQUIRED", "AI", "APPROVED"),      # 공고 8: 둘 다 확정·유형 같다 → 대표 줄
        (15, 8, d, "REQUIRED", "AI", "APPROVED"),
        (16, 9, d, "UNSPECIFIED", "AI", "PENDING"),    # 공고 9: 대표 대기 REQUIRED vs 중복 대기 UNSPECIFIED → 대표 줄
        (17, 9, h, "REQUIRED", "AI", "PENDING"),
    ]
    db.executemany("INSERT INTO posting_requirement (id, posting_id, skill_id, requirement_type, extracted_by, "
                   "review_status) VALUES (?, ?, ?, ?, ?, ?)", [(i, p, s, t, e, r) for i, p, s, t, e, r in reqs])
    body = render_sql(aliases, merges, with_header=False, extra=extra)
    body = body.replace(" FROM DUAL WHERE", " WHERE")  # sqlite 에는 DUAL 이 없다
    snap = lambda: (db.execute("SELECT id, competency_id, name FROM skill ORDER BY id").fetchall(),
                    db.execute("SELECT skill_id, alias FROM skill_alias ORDER BY id").fetchall())
    db.executescript(body)
    first = snap()
    db.executescript(body)
    assert snap() == first, "SQL 을 두 번 넣으니 결과가 바뀌었다"
    for e in extra:
        row = db.execute("SELECT id, competency_id FROM skill WHERE name = ?", (e["skill"],)).fetchone()
        assert row and row[1] == e["competency_id"], f"추가 기술 {e['skill']} 이 없거나 역량이 다르다"
        got = db.execute("SELECT COUNT(*) FROM skill_alias WHERE skill_id = ?", (row[0],)).fetchone()[0]
        assert got == sum(1 for d in all_alias if d["canonical"] == e["skill"]), f"{e['skill']} 별칭 수가 다르다"
    assert db.execute("SELECT COUNT(*) FROM skill WHERE LOWER(name) = 'angularjs'").fetchone()[0] == 0
    assert db.execute("SELECT COUNT(*) FROM skill_alias WHERE LOWER(alias) = 'angularjs'").fetchone()[0] == 0
    assert sid(dup) is None, "중복 기술이 남았다"
    rows = db.execute("SELECT id, posting_id, skill_id FROM posting_requirement ORDER BY posting_id, id").fetchall()
    assert rows == [(1, 1, h), (3, 2, h), (5, 3, h), (7, 4, h), (8, 5, h), (11, 6, h), (13, 7, h), (14, 8, h),
                    (17, 9, h)], rows
    count = db.execute("SELECT COUNT(*) FROM skill_alias").fetchone()[0]
    assert count == len(all_alias), (count, len(all_alias))
    db.close()
    _self_test_existing_variants(skills, aliases, merges, extra)
    print(f"self-test 통과: 별칭 {count}개, 그중 합친 중복 기술 {len(merges)}개, 추가 대표 기술 {len(extra)}개, "
          f"검수 {len(review)}건")


def _self_test_existing_variants(skills, aliases, merges, extra):
    """이미 운영 중인 DB 에 서버가 Vue.js·Vue 3·웹소켓 같은 표기로 기술을 따로 만들어 둔 경우: 대표 기술로 합쳐지고
    요구 줄·별칭이 옮겨지며 공고마다 한 줄만 남는지, 두 번 넣어도 같은지 본다."""
    db = sqlite3.connect(":memory:")
    db.executescript("""
        CREATE TABLE skill (id INTEGER PRIMARY KEY AUTOINCREMENT, competency_id INT, name TEXT UNIQUE COLLATE NOCASE);
        CREATE TABLE skill_alias (id INTEGER PRIMARY KEY AUTOINCREMENT, skill_id INT, alias TEXT UNIQUE COLLATE NOCASE);
        CREATE TABLE posting_requirement (id INTEGER PRIMARY KEY, posting_id INT, competency_id INT, skill_id INT,
            requirement_type TEXT, extracted_by TEXT, review_status TEXT);
    """)
    for n in skills:
        db.execute("INSERT INTO skill (competency_id, name) VALUES (1, ?)", (n,))
    one = lambda q, *a: db.execute(q, a).fetchone()[0]
    db.execute("INSERT INTO skill (competency_id, name) VALUES (1, 'Vue.js')")  # 역량도 대표(10)와 다르다
    db.execute("INSERT INTO skill (competency_id, name) VALUES (1, 'Vue 3')")
    db.execute("INSERT INTO skill (competency_id, name) VALUES (3, '웹소켓')")
    db.execute("INSERT INTO skill (competency_id, name) VALUES (1, 'OAuth2')")
    db.execute("INSERT INTO skill (competency_id, name) VALUES (5, 'OAuth 2.0')")  # 대표 기술이 다른 역량으로 이미 있다
    vjs, v3, ws, oa, oa2 = (one("SELECT id FROM skill WHERE name = ?", n)
                            for n in ("Vue.js", "Vue 3", "웹소켓", "OAuth2", "OAuth 2.0"))
    db.execute("INSERT INTO skill_alias (skill_id, alias) VALUES (?, 'VueJs 사용')", (vjs,))  # Vue.js 에 붙어 있던 별칭
    # (id, 공고, 기술, 유형, 추출 주체, 검수 상태)
    reqs = [
        (1, 1, vjs, "REQUIRED", "AI", "PENDING"),       # 공고 1: Vue.js 한 줄 → Vue 로 옮긴다
        (2, 2, vjs, "PREFERRED", "AI", "PENDING"),      # 공고 2: Vue.js 대기 PREFERRED vs Vue 3 승인 → Vue 3 줄이 남는다
        (3, 2, v3, "PREFERRED", "AI", "APPROVED"),
        (4, 3, v3, "REQUIRED", "AI", "PENDING"),        # 공고 3: Vue 3 한 줄 → 옮긴다
        (5, 4, oa, "REQUIRED", "AI", "PENDING"),        # 공고 4: OAuth2 대기 vs OAuth 2.0 대기, 같은 점수 → 대표 줄
        (6, 4, oa2, "REQUIRED", "AI", "PENDING"),
        (7, 5, ws, "REQUIRED", "AI", "PENDING"),        # 공고 5: 웹소켓 한 줄 → WebSocket 으로 옮긴다
        (8, 6, oa2, "REQUIRED", "AI", "PENDING"),       # 공고 6: 대표 줄만 (그대로)
    ]
    db.executemany("INSERT INTO posting_requirement (id, posting_id, skill_id, requirement_type, extracted_by, "
                   "review_status) VALUES (?, ?, ?, ?, ?, ?)", reqs)
    body = render_sql(aliases, merges, with_header=False, extra=extra).replace(" FROM DUAL WHERE", " WHERE")
    snap = lambda: (db.execute("SELECT id, competency_id, name FROM skill ORDER BY id").fetchall(),
                    db.execute("SELECT skill_id, alias FROM skill_alias ORDER BY id").fetchall(),
                    db.execute("SELECT id, posting_id, skill_id FROM posting_requirement ORDER BY id").fetchall())
    db.executescript(body)
    first = snap()
    db.executescript(body)
    assert snap() == first, "기존 DB 에서 SQL 을 두 번 넣으니 결과가 바뀌었다"
    vue, wsock = (one("SELECT id FROM skill WHERE name = ?", n) for n in ("Vue", "WebSocket"))
    assert one("SELECT competency_id FROM skill WHERE id = ?", vue) == 10
    assert one("SELECT competency_id FROM skill WHERE id = ?", oa2) == 1, "이미 있던 대표 기술의 역량을 맞추지 않았다"
    for n in ("Vue.js", "Vue 3", "웹소켓", "OAuth2"):
        assert one("SELECT COUNT(*) FROM skill WHERE name = ?", n) == 0, f"{n} 기술이 남았다"
    assert one("SELECT COUNT(*) FROM skill WHERE LOWER(name) IN ('vue', 'websocket')") == 2
    rows = db.execute("SELECT id, posting_id, skill_id FROM posting_requirement ORDER BY posting_id").fetchall()
    assert rows == [(1, 1, vue), (3, 2, vue), (4, 3, vue), (6, 4, oa2), (7, 5, wsock), (8, 6, oa2)], rows
    al = dict(db.execute("SELECT alias, skill_id FROM skill_alias").fetchall())
    assert al["Vue.js"] == vue and al["VueJS"] == vue and al["Vue3"] == vue, al
    assert al["웹소켓"] == wsock and al["OAuth2"] == oa2
    assert al["VueJs 사용"] == vue, "Vue.js 에 붙어 있던 별칭이 옮겨지지 않았다"
    assert one("SELECT COUNT(*) FROM skill_alias WHERE skill_id NOT IN (SELECT id FROM skill)") == 0
    assert one("SELECT COUNT(*) FROM posting_requirement WHERE skill_id NOT IN (SELECT id FROM skill)") == 0
    db.close()


def main():
    if "--self-test" in sys.argv[1:]:
        self_test()
        return
    skills, aliases, merges, review, skipped, extra = run_all()
    kinds = Counter(r["kind"] for r in review)
    print(f"요구 시드 기술 {len(skills)}개 + 추가 대표 기술 {len(extra)}개 → 별칭 {len(aliases) + len(merges)}개 "
          f"(그중 중복 기술을 합친 것 {len(merges)}개), 검수 {len(review)}건 {dict(kinds)}, 시드에 없어 건너뛴 사전 줄 {skipped}")
    print(f"→ {OUT_SQL.relative_to(ROOT)}, {OUT_REVIEW.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
