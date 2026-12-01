"""공고 40건 시드 생성 (W2-01, JL03·JL05).

data/seed/postings_v1/ 의 postings_meta.csv(메타데이터)와 bodies/NN.txt(공고 본문)를 합쳐
job_posting.csv 와 seed_postings_v1.sql 을 만든다.

    python -I data/scripts/build_postings_v1.py

규칙
- 직무별 10건, 4직무 = 40건. id 는 1~40, 본문 파일 이름은 id 두 자리(01.txt).
- eval_split 은 직무별로 TUNE 5건 · EVAL 5건. 고정 시드로 나눠 다시 돌려도 같다.
- content_hash = 본문(보이지 않는 문자 제거, 앞뒤 공백 제거, 줄바꿈 LF 통일)의 SHA-256.
- 본문이 비었거나 이메일·전화번호가 있으면 멈춘다 (개인정보는 지우고 다시 돌린다).
- registered_by 는 운영자 계정 시드가 없어 NULL 로 둔다.
"""
import csv
import hashlib
import random
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DIR = ROOT / "data" / "seed" / "postings_v1"
META_CSV = DIR / "postings_meta.csv"
BODIES = DIR / "bodies"
OUT_CSV = DIR / "job_posting.csv"
OUT_SQL = DIR / "seed_postings_v1.sql"

SPLIT_SEED = 20261201
PER_ROLE = 10
TUNE_PER_ROLE = 5
ROLE_IDS = (1, 2, 3, 4)
CAREERS = {"NEWCOMER", "EXPERIENCED", "ANY"}

# ERD v1.3 job_posting 칸 순서 + body (ERD 에 아직 없는 칸, 12/02 회의 안건)
COLUMNS = [
    "id", "provider", "external_id", "title", "company", "job_role_id", "career_condition",
    "source_url", "ncs_codes", "published_at", "expires_at", "collected_at", "content_hash",
    "eval_split", "registered_by", "body",
]
NULLABLE = {"ncs_codes", "published_at", "expires_at", "registered_by"}
INT_COLUMNS = {"id", "job_role_id", "registered_by"}

EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+")
PHONE = re.compile(r"\b0\d{1,2}[-.\s]?\d{3,4}[-.\s]?\d{4}\b")


def read_body(posting_id):
    text = (BODIES / f"{posting_id:02d}.txt").read_text(encoding="utf-8-sig")
    # 채용 페이지에서 복사하면 따라오는 보이지 않는 문자(폭 없는 공백, BOM, NBSP)를 정리한다.
    text = text.replace("​", "").replace("﻿", "").replace("\xa0", " ")
    return text.replace("\r\n", "\n").replace("\r", "\n").strip()


def assign_splits(rows):
    rng = random.Random(SPLIT_SEED)
    by_role = defaultdict(list)
    for row in rows:
        by_role[row["job_role_id"]].append(row["id"])
    split = {}
    for role_id in sorted(by_role):
        ids = sorted(by_role[role_id])
        tune = set(rng.sample(ids, TUNE_PER_ROLE))
        for posting_id in ids:
            split[posting_id] = "TUNE" if posting_id in tune else "EVAL"
    return split


def validate(rows):
    errors = []
    if len(rows) != PER_ROLE * len(ROLE_IDS):
        errors.append(f"공고 수 {len(rows)}건 (40건이어야 함)")
    if sorted(r["id"] for r in rows) != list(range(1, len(rows) + 1)):
        errors.append("id 는 1부터 빠짐없이 이어져야 함")
    per_role = Counter(r["job_role_id"] for r in rows)
    for role_id in ROLE_IDS:
        if per_role[role_id] != PER_ROLE:
            errors.append(f"job_role_id={role_id} 공고 {per_role[role_id]}건 (10건이어야 함)")
    dupes = [k for k, n in Counter((r["provider"], r["external_id"]) for r in rows).items() if n > 1]
    if dupes:
        errors.append(f"(provider, external_id) 중복: {dupes}")
    for r in rows:
        tag = f"id={r['id']}"
        if r["career_condition"] not in CAREERS:
            errors.append(f"{tag} career_condition 값 오류: {r['career_condition']}")
        if not r["body"]:
            errors.append(f"{tag} 본문 비어 있음 → bodies/{r['id']:02d}.txt")
            continue
        for label, pattern in (("이메일", EMAIL), ("전화번호", PHONE)):
            if pattern.search(r["body"]):
                errors.append(f"{tag} 본문에 {label} 있음 → 지우고 다시 실행")
    return errors


def sql_value(column, value):
    if value is None or value == "":
        if column in NULLABLE:
            return "NULL"
    if column in INT_COLUMNS:
        return str(value)
    text = str(value).replace("\\", "\\\\").replace("'", "''").replace("\n", "\\n")
    return f"'{text}'"


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    with META_CSV.open(encoding="utf-8-sig", newline="") as f:
        rows = list(csv.DictReader(f))
    for row in rows:
        row["id"] = int(row["id"])
        row["job_role_id"] = int(row["job_role_id"])
        row["body"] = read_body(row["id"])
        row["content_hash"] = hashlib.sha256(row["body"].encode("utf-8")).hexdigest()
        row["registered_by"] = None

    errors = validate(rows)
    if errors:
        print("시드를 만들지 않았습니다:", *errors, sep="\n- ", file=sys.stderr)
        sys.exit(1)

    split = assign_splits(rows)
    for row in rows:
        row["eval_split"] = split[row["id"]]
    rows.sort(key=lambda r: r["id"])

    with OUT_CSV.open("w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=COLUMNS, lineterminator="\n")
        writer.writeheader()
        for row in rows:
            writer.writerow({c: "" if row[c] is None else row[c] for c in COLUMNS})

    values = ",\n".join(
        "  (" + ", ".join(sql_value(c, row[c]) for c in COLUMNS) + ")" for row in rows
    )
    OUT_SQL.write_text(
        "-- 공고 40건 시드 (W2-01). data/scripts/build_postings_v1.py 가 생성한다. 직접 고치지 않는다.\n"
        "-- 출처: 각 회사 채용 페이지(source_url), 수집일 collected_at. 학습·평가용으로만 쓴다.\n"
        "SET NAMES utf8mb4;\n\n"
        f"INSERT INTO job_posting ({', '.join(COLUMNS)}) VALUES\n{values};\n",
        encoding="utf-8",
    )
    counts = Counter((r["job_role_id"], r["eval_split"]) for r in rows)
    print(f"{len(rows)}건 → {OUT_CSV.name}, {OUT_SQL.name}")
    for role_id in ROLE_IDS:
        print(f"  job_role_id={role_id}: TUNE {counts[(role_id, 'TUNE')]} · EVAL {counts[(role_id, 'EVAL')]}")


if __name__ == "__main__":
    main()
