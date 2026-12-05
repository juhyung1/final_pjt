"""B7 AI 평가 리포트: 기능(feature) × prompt_version 별 운영 지표 + 오프라인 평가 + 자동 검사 + (B1 채택률)을 한 표로 모은다.

읽기만 한다. DB 는 `mysql` CLI(--batch)로 SELECT 만 보내고, 세션을 READ ONLY 로 연다. 프롬프트·응답 원문·사용자 이름은 읽지 않는다.
실제 GMS/OpenAI 호출은 하지 않는다.

사용:
  python -X utf8 data/scripts/ai_report.py --self-test
  python -X utf8 data/scripts/ai_report.py                              # 저장소 루트 .env 의 DB_* 로 접속, 전체 기간
  python -X utf8 data/scripts/ai_report.py --from 2026-12-01 --to 2026-12-31 --exclude-login 'test%' --exclude-login 'demo%'
  python -X utf8 data/scripts/ai_report.py --no-db                       # DB 없이 오프라인 평가·자동 검사만
  python -X utf8 data/scripts/ai_report.py --score extract-v4=data/eval/extract_score/extract-v4.json

입력:
  A. 운영 로그: DB 의 ai_job · ai_call_log · ai_result (없는 테이블은 "테이블 없음"으로 적고 넘어간다)
  B. 오프라인 평가: eval_extract.py --out 으로 만든 score.json. 기본 폴더 data/eval/extract_score/*.json
     (파일 이름에서 prompt_version 을 찾는다. 예: extract-v4.json, score-extract-v4.json. 아니면 --score 버전=경로)
     --agreement --out 으로 만든 교차 일치도 JSON(skillF1 키)도 같은 폴더에서 읽는다.
  C. WT-04 자동 검사: data/eval/ai_audit/report-*.md 중 가장 최근 것의 표를 인용한다.
  D. B1 채택률: B1(경험→역량 추천, skill_tag_suggestion) 행 단위로 결정된 추천 중 수락 비율과 결정률을 낸다.
출력: data/eval/ai_report/report-<날짜>.md · .json
"""
import argparse
import json
import math
import os
import re
import shutil
import sqlite3
import subprocess
import sys
import tempfile
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = ROOT / "data/eval/ai_report"
SCORE_DIR = ROOT / "data/eval/extract_score"
AUDIT_DIR = ROOT / "data/eval/ai_audit"
DEFAULT_MYSQL = "C:/Program Files/MySQL/MySQL Server 8.4/bin/mysql.exe"

FEATURES = ["BRIEFING", "EXPERIMENT", "RETRO", "EXTRACT", "POSTING_HELPER", "COVER_DRAFT", "COVER_REVIEW", "SKILL_TAG"]
VALIDATION_PREFIX = "AI_INVALID_OUTPUT"  # AiJobRunner: 검사기 실패는 "AI_INVALID_OUTPUT:코드", 호출 자체의 실패는 클라이언트 코드 그대로
NO_VERSION = "(미기록)"
MIN_N = 10  # 이보다 적으면 "표본 적음"
NEEDED = {
    "ai_job": ["id", "owner_id", "feature", "status", "prompt_version", "created_at"],
    "ai_call_log": ["ai_job_id", "id", "token_usage", "latency_ms", "validation_error"],
    "ai_result": ["ai_job_id", "validated"],
}

# B1(경험→역량 추천, WD-01): 추천 역량 하나가 한 행이다 (이인지 B1 변경 기록 "B7 채택률 집계 쿼리").
#   table: 추천 행 테이블, job_col: 그 행이 가리키는 ai_job.id 컬럼,
#   confirmed_expr: 수락한 추천, decided_expr: 결정한 추천(PENDING 제외). t. 접두어를 쓴다.
# 채택률 = 수락 행 / 결정 행, 결정률 = 결정 행 / 추천 행, ai_job.prompt_version 별 (12/05 임주형·이인지).
#   분모를 ai_job 수가 아니라 행 수로 한 이유: 사용자가 추천 역량마다 따로 수락·거절한다.
#   결정률을 같이 내는 이유: PENDING 을 분모에서 빼므로, 결정을 미룬 추천이 많으면 채택률만으로는 부풀려 보인다.
B1_SPEC = {"table": "skill_tag_suggestion", "job_col": "ai_job_id",
           "confirmed_expr": "t.decision = 'ACCEPTED'", "decided_expr": "t.decision <> 'PENDING'"}
SAFE_EXPR = re.compile(r"^[A-Za-z0-9_.=<>!' ()]+$")
IDENT = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")


# ---------------------------------------------------------------- DB (읽기 전용)

class DbError(Exception):
    pass


class MysqlCli:
    """mysql CLI --batch 로 SELECT 만 보낸다. 비밀번호는 환경 변수(MYSQL_PWD)로만 넘기고 어디에도 출력하지 않는다."""

    def __init__(self, env, mysql_path=None):
        self.exe = mysql_path or shutil.which("mysql") or (DEFAULT_MYSQL if Path(DEFAULT_MYSQL).exists() else None)
        if not self.exe:
            raise DbError("mysql 클라이언트를 찾지 못했다 (--mysql 로 경로를 준다)")
        m = re.match(r"jdbc:mysql://([^/:?]+)(?::(\d+))?/([^?]+)", env.get("DB_URL", ""))
        if not m or not env.get("DB_USERNAME"):
            raise DbError(".env 의 DB_URL·DB_USERNAME 을 읽지 못했다")
        self.host, self.port, self.name = m.group(1), m.group(2) or "3306", m.group(3)
        self.user, self.password = env["DB_USERNAME"], env.get("DB_PASSWORD", "")
        self.label = f"MySQL `{self.name}` (읽기 전용)"

    def query(self, sql):
        if not re.match(r"^\s*SELECT\b", sql, re.I):
            raise DbError("SELECT 만 보낼 수 있다")
        cmd = [self.exe, "-h", self.host, "-P", self.port, "-u", self.user, "--batch", "--default-character-set=utf8mb4",
               "--init-command=SET SESSION TRANSACTION READ ONLY", "-D", self.name, "-e", sql]
        proc = subprocess.run(cmd, capture_output=True, env={**os.environ, "MYSQL_PWD": self.password})
        if proc.returncode != 0:
            msg = proc.stderr.decode("utf-8", "replace").strip().splitlines()
            detail = msg[-1] if msg else f"종료 코드 {proc.returncode}"
            raise DbError("mysql 실패: " + (detail.replace(self.password, "***") if self.password else detail))
        lines = proc.stdout.decode("utf-8", "replace").splitlines()
        if not lines:
            return []
        head = lines[0].split("\t")
        return [dict(zip(head, [None if v == "NULL" else v for v in line.split("\t")])) for line in lines[1:]]

    def tables(self):
        return {r["t"] for r in self.query("SELECT table_name AS t FROM information_schema.tables WHERE table_schema = DATABASE()")}

    def columns(self, table):
        return {r["c"] for r in self.query(
            f"SELECT column_name AS c FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = '{table}'")}


class SqliteDb:
    """--self-test 용 메모리 DB. 집계 코드가 쓰는 SQL 이 두 방언에서 같게 돈다."""

    def __init__(self, conn, label="sqlite(self-test)"):
        self.conn, self.label = conn, label

    def query(self, sql):
        cur = self.conn.execute(sql)
        names = [d[0] for d in cur.description]
        return [{n: (None if v is None else str(v)) for n, v in zip(names, row)} for row in cur.fetchall()]

    def tables(self):
        return {r[0] for r in self.conn.execute("SELECT name FROM sqlite_master WHERE type='table'")}

    def columns(self, table):
        return {r[1] for r in self.conn.execute(f"PRAGMA table_info({table})")}


def read_env(path=None):
    """KEY=VALUE 줄만 읽는다. 값은 호출한 쪽에서만 쓰고 출력하지 않는다. 폴더를 위로 올라가며 .env 를 찾는다(worktree 대응)."""
    candidates = [Path(path)] if path else [p / ".env" for p in [ROOT, *ROOT.parents]]
    for f in candidates:
        if f.is_file():
            env = {}
            for line in f.read_text(encoding="utf-8").splitlines():
                if "=" in line and not line.lstrip().startswith("#"):
                    k, v = line.split("=", 1)
                    env[k.strip()] = v.strip()
            return env
    raise DbError(".env 를 찾지 못했다 (--env 로 경로를 준다)")


# ---------------------------------------------------------------- A. 운영 로그

def pct(n, d):
    return None if not d else round(n / d, 3)


def p95(values):
    if not values:
        return None
    s = sorted(values)
    return s[max(0, math.ceil(0.95 * len(s)) - 1)]


def mean(values):
    return round(sum(values) / len(values), 1) if values else None


def to_int(v):
    return None if v is None or v == "" else int(float(v))


def code_of(err):
    """validation_error → (종류, 코드). 'AI_INVALID_OUTPUT:UNKNOWN_EVIDENCE_ID...' → ('검증', 'UNKNOWN_EVIDENCE_ID')."""
    if err.startswith(VALIDATION_PREFIX + ":"):
        rest = err[len(VALIDATION_PREFIX) + 1:].strip()
        return "검증", re.split(r"[:\s(]", rest, 1)[0] or "(코드 없음)"
    return "호출", err.split(":", 1)[0]


def where_clause(date_from, date_to, excludes, with_users):
    parts = []
    if date_from:
        parts.append(f"j.created_at >= '{date_from} 00:00:00'")
    if date_to:  # --to 는 그날 끝까지
        parts.append(f"j.created_at < '{(date.fromisoformat(date_to) + timedelta(days=1)).isoformat()} 00:00:00'")
    if with_users:
        for p in excludes:
            parts.append(f"u.login_id NOT LIKE '{p}'")
    return (" AND " + " AND ".join(parts)) if parts else ""


def ops_report(db, tables, date_from, date_to, excludes, min_n):
    """feature × prompt_version 별 운영 지표. 반환: (행 목록, 메모 목록, 상태)."""
    notes = []
    has_result = True
    for t, cols in NEEDED.items():
        if t not in tables:
            notes.append(f"테이블 없음: {t}" + (" (결과 저장 확인을 건너뜀)" if t == "ai_result" else ""))
            if t != "ai_result":
                return [], notes, "테이블 없음"
            has_result = False
        else:
            missing = [c for c in cols if c not in db.columns(t)]
            if missing:
                notes.append(f"컬럼 없음: {t}.{', '.join(missing)}")
                if t != "ai_result":
                    return [], notes, "컬럼 없음"
                has_result = False
    with_users = bool(excludes) and "users" in tables
    if excludes and not with_users:
        notes.append("users 테이블이 없어 계정 제외를 못 했다")
    join_u = " JOIN users u ON u.id = j.owner_id" if with_users else ""
    flt = where_clause(date_from, date_to, excludes, with_users)
    jobs = db.query("SELECT j.id AS id, j.feature AS feature, j.status AS status, j.prompt_version AS version "
                    f"FROM ai_job j{join_u} WHERE 1=1{flt}")
    calls = db.query("SELECT c.ai_job_id AS job, c.token_usage AS tokens, c.latency_ms AS latency, c.validation_error AS err "
                     f"FROM ai_call_log c JOIN ai_job j ON j.id = c.ai_job_id{join_u} WHERE 1=1{flt} ORDER BY c.id")
    results = {}
    if has_result:
        for r in db.query("SELECT r.ai_job_id AS job, r.validated AS ok FROM ai_result r "
                          f"JOIN ai_job j ON j.id = r.ai_job_id{join_u} WHERE 1=1{flt}"):
            results[r["job"]] = r["ok"] in ("1", "true", "True")
    by_job = defaultdict(list)
    for c in calls:
        by_job[c["job"]].append(c)
    groups = defaultdict(list)
    for j in jobs:
        groups[(j["feature"], j["version"] or NO_VERSION)].append(j)
    rows = []
    for (feature, version), js in sorted(groups.items(), key=lambda kv: (feature_rank(kv[0][0]), kv[0][1])):
        status = Counter(j["status"] for j in js)
        all_rows = [c for j in js for c in by_job.get(j["id"], [])]
        # AiJobRunner.fail(jobId, null, null, 코드) 는 모델을 부르지 않은 실패(입력 준비·결과 저장 실패,
        # 분석·공고 삭제 등)에도 기록 한 줄을 남긴다. 이 줄은 latency_ms 가 비어 있다. 모델 호출은
        # 클라이언트 오류까지 늘 지연을 적으므로, 호출 단위 지표는 지연이 있는 줄만 센다.
        # 작업의 최종 실패 코드(finalFailureCodes)는 이 줄까지 포함해 마지막 줄로 본다.
        cs = [c for c in all_rows if to_int(c["latency"]) is not None]
        kinds = [code_of(c["err"]) if c["err"] else None for c in cs]
        val_fail = sum(1 for k in kinds if k and k[0] == "검증")
        call_err = sum(1 for k in kinds if k and k[0] == "호출")
        retried = [j for j in js if any(c["err"] and code_of(c["err"])[0] == "검증" for c in by_job.get(j["id"], []))]
        recovered = [j for j in retried if j["status"] == "SUCCEEDED"]
        final = Counter()
        for j in js:
            if j["status"] == "FAILED" and by_job.get(j["id"]) and by_job[j["id"]][-1]["err"]:
                last = by_job[j["id"]][-1]
                kind, code = code_of(last["err"])
                if to_int(last["latency"]) is None:  # 모델 호출 없이 끝난 실패(입력 준비·결과 저장 등)
                    kind = "작업"
                final[f"{kind}:{code}"] += 1
        lat = [to_int(c["latency"]) for c in cs if to_int(c["latency"]) is not None]
        tok = [to_int(c["tokens"]) for c in cs if to_int(c["tokens"]) is not None]
        job_tok = [sum(to_int(c["tokens"]) or 0 for c in by_job[j["id"]]) for j in js
                   if any(to_int(c["tokens"]) is not None for c in by_job.get(j["id"], []))]
        succeeded = [j for j in js if j["status"] == "SUCCEEDED"]
        rows.append({
            "feature": feature, "promptVersion": version, "jobs": len(js),
            "succeeded": status["SUCCEEDED"], "failed": status["FAILED"],
            "unfinished": len(js) - status["SUCCEEDED"] - status["FAILED"],
            "successRate": pct(status["SUCCEEDED"], len(js)),
            "cacheHits": sum(1 for j in succeeded if not by_job.get(j["id"])),
            "succeededWithoutValidatedResult": sum(1 for j in succeeded if not results.get(j["id"])) if has_result else None,
            "calls": len(cs), "nonCallFailureRows": len(all_rows) - len(cs),
            "validationFailCalls": val_fail, "callErrorCalls": call_err,
            "validationFailRate": pct(val_fail, len(cs)), "callErrorRate": pct(call_err, len(cs)),
            "callCodes": dict(Counter(f"{k[0]}:{k[1]}" for k in kinds if k).most_common()),
            "finalFailureCodes": dict(final.most_common()),
            "retriedJobs": len(retried), "recoveredJobs": len(recovered), "recoveryRate": pct(len(recovered), len(retried)),
            "avgLatencyMs": mean(lat), "p95LatencyMs": p95(lat),
            "avgTokensPerCall": mean(tok), "avgTokensPerJob": mean(job_tok),
            "lowSample": len(js) < min_n,
        })
    return rows, notes, "있음" if rows else "기록 없음"


def feature_rank(f):
    return FEATURES.index(f) if f in FEATURES else len(FEATURES)


# ---------------------------------------------------------------- B. 오프라인 평가 결과

VERSION_IN_NAME = re.compile(r"[a-z][a-z-]*-v\d+")


def read_scores(score_dir, explicit):
    """score.json·agreement.json 을 prompt_version 별로 모은다. 반환: {version: {...}}, 일치도 목록, 메모"""
    files = [(None, p) for p in sorted(Path(score_dir).glob("*.json"))] if Path(score_dir).is_dir() else []
    files += [(v, Path(p)) for v, p in explicit]
    out, agreements, notes = {}, [], []
    for version, path in files:
        try:
            d = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError) as e:
            notes.append(f"{path.name}: 읽지 못함 ({type(e).__name__})")
            continue
        if "skillF1" in d and "ai" not in d:
            agreements.append({"file": path.name, "postings": d.get("postings"), "skillF1": d.get("skillF1"),
                               "typeAgreement": d.get("typeAgreement")})
            continue
        if "ai" not in d:
            notes.append(f"{path.name}: eval_extract.py 결과가 아니라 건너뜀")
            continue
        name = re.sub(r"^(score|eval)[-_]", "", path.stem)
        m = VERSION_IN_NAME.fullmatch(name) or re.search(r"[a-z]+-v\d+", name)
        version = version or (m.group(0) if m else path.stem)
        ai, dic = d["ai"], d.get("dictionary")
        out[version] = {
            "file": path.name, "postings": ai["postings"], "precision": ai["precision"], "recall": ai["recall"],
            "microF1": ai["microF1"], "tp": ai["tp"], "fp": ai["fp"], "fn": ai["fn"],
            "noGoldFalsePositives": ai.get("noGoldFalsePositives"), "confusion": ai.get("confusion", {}),
            "dictionary": None if not dic else {"precision": dic["precision"], "recall": dic["recall"], "microF1": dic["microF1"]},
            "f1VsDictionary": None if not dic else round(ai["microF1"] - dic["microF1"], 3),
        }
    return out, agreements, notes


# ---------------------------------------------------------------- C. WT-04 자동 검사 보고서

AUDIT_ROW = re.compile(r"^\|\s*(출력 필드|근거 ID 존재·소유권|실험 제안 구조·가용 시간|삭제 근거 재노출)\s*\|\s*(\d+)\s*\|\s*(\d+)\s*\|\s*(\d+)\s*\|")


def read_audit(audit_dir):
    reports = sorted(Path(audit_dir).glob("report-*.md")) if Path(audit_dir).is_dir() else []
    if not reports:
        return {"status": "보고서 없음", "checks": []}
    latest = reports[-1]
    checks = []
    for line in latest.read_text(encoding="utf-8").splitlines():
        m = AUDIT_ROW.match(line)
        if m:
            n, ok, bad = int(m.group(2)), int(m.group(3)), int(m.group(4))
            checks.append({"check": m.group(1), "n": n, "pass": ok, "fail": bad, "failRate": pct(bad, n)})
    return {"status": "인용" if checks else "표를 찾지 못함", "file": latest.name,
            "date": (re.search(r"\d{4}-\d{2}-\d{2}", latest.name) or re.search(r"()", "")).group(0) or None,
            "checks": checks, "note": "최신 보고서 수치를 그대로 인용한다. prompt_version 별로 나뉘지 않고 BRIEFING·EXPERIMENT·RETRO 합계다 (재계산은 백엔드 AiOutputAudit, DB 필요)."}


# ---------------------------------------------------------------- D. B1 채택률

DEFINITION = "채택률 = 수락한 추천 ÷ 결정한 추천(PENDING 제외), 결정률 = 결정한 추천 ÷ 추천. 추천 역량 하나가 한 행, prompt_version 별 (ai_job feature=SKILL_TAG)"

def adoption(db, tables, spec, date_from, date_to, excludes):
    if not spec:
        return {"status": "미연결", "reason": "B1(역량 추천·사용자 확정) 테이블이 master 에 아직 없다. 이름이 정해지면 ai_report.py 의 B1_SPEC 을 채운다.",
                "definition": DEFINITION, "rows": []}
    for name in (spec["table"], spec["job_col"]):
        if not IDENT.match(name):
            raise DbError("B1_SPEC 의 이름이 식별자가 아니다")
    for key in ("confirmed_expr", "decided_expr"):
        if not SAFE_EXPR.match(spec[key]):
            raise DbError(f"B1_SPEC.{key} 에 쓸 수 없는 문자가 있다")
    if spec["table"] not in tables:
        return {"status": "테이블 없음", "reason": f"{spec['table']}", "rows": []}
    with_users = bool(excludes) and "users" in tables
    join_u = " JOIN users u ON u.id = j.owner_id" if with_users else ""
    flt = where_clause(date_from, date_to, excludes, with_users)
    rows = db.query(f"SELECT j.prompt_version AS version, COUNT(*) AS n, "
                    f"SUM(CASE WHEN {spec['decided_expr']} THEN 1 ELSE 0 END) AS decided, "
                    f"SUM(CASE WHEN {spec['confirmed_expr']} THEN 1 ELSE 0 END) AS ok "
                    f"FROM {spec['table']} t JOIN ai_job j ON j.id = t.{spec['job_col']}{join_u} WHERE 1=1{flt} GROUP BY j.prompt_version")
    out = []
    for r in rows:
        n, d, ok = int(r["n"]), int(r["decided"] or 0), int(r["ok"] or 0)
        out.append({"promptVersion": r["version"] or NO_VERSION, "recommended": n, "decided": d, "confirmed": ok,
                    "adoptionRate": pct(ok, d), "decidedRate": pct(d, n)})
    return {"status": "연결" if out else "기록 없음", "definition": DEFINITION, "rows": sorted(out, key=lambda r: r["promptVersion"])}


# ---------------------------------------------------------------- 리포트 조립·출력

def build(args, db, today, note_extra=None):
    notes = list(note_extra or [])
    tables = set()
    ops, ops_status = [], "DB 미사용"
    if db:
        tables = db.tables()
        ops, ops_notes, ops_status = ops_report(db, tables, args.date_from, args.date_to, args.exclude_login, args.min_n)
        notes += ops_notes
    scores, agreements, score_notes = read_scores(args.score_dir, args.score)
    notes += score_notes
    audit = read_audit(args.audit_dir)
    b1 = adoption(db, tables, B1_SPEC, args.date_from, args.date_to, args.exclude_login) if db else adoption(None, set(), None, None, None, [])
    return {
        "date": today.isoformat(), "period": {"from": args.date_from, "to": args.date_to},
        "source": {"db": db.label if db else "없음", "excludeLogin": args.exclude_login, "minN": args.min_n},
        "ops": {"status": ops_status, "rows": ops}, "extract": {"scores": scores, "agreements": agreements,
        "status": "있음" if scores else "평가 전"}, "audit": audit, "b1": b1, "notes": notes,
    }


def f(v, nd=3):
    return "-" if v is None else (f"{v:.{nd}f}" if isinstance(v, float) else str(v))


def rate(n, d, v):
    return "-" if v is None else f"{v * 100:.1f}% ({n}/{d})"


def codes(d, limit=4):
    return ", ".join(f"{k} {n}" for k, n in list(d.items())[:limit]) or "-"


def render(rep):
    L = []
    p = rep["period"]
    L += [f"# AI 평가 리포트 ({rep['date']})", "",
          f"- 기간: {p['from'] or '처음'} ~ {p['to'] or '지금'} · 데이터: {rep['source']['db']}"
          + (f" · 제외 계정: {', '.join(rep['source']['excludeLogin'])}" if rep["source"]["excludeLogin"] else ""),
          f"- 표본이 {rep['source']['minN']}건보다 적으면 '표본 적음'으로 표시한다. 같은 표를 JSON 으로도 저장했다.", ""]

    # 요약 (발표용)
    ops = rep["ops"]["rows"]
    scores = rep["extract"]["scores"]
    L += ["## 요약 (발표용)", "",
          "| 기능 | prompt_version | 작업 N | 성공률 | 검증 실패율(호출) | 재시도 회복 | p95 지연 | 추출 F1 · B1 채택률 | 표본 |",
          "|---|---|---|---|---|---|---|---|---|"]
    keys = {(r["feature"], r["promptVersion"]): r for r in ops}
    for v in scores:
        keys.setdefault(("EXTRACT", v), None)
    adopt = {r["promptVersion"]: r for r in rep["b1"]["rows"]}
    for (feat, ver), r in sorted(keys.items(), key=lambda kv: (feature_rank(kv[0][0]), kv[0][1])):
        extra = "-"
        if feat == "EXTRACT":
            extra = f"F1 {scores[ver]['microF1']:.3f}" if ver in scores else "평가 전"
        elif feat == "SKILL_TAG":
            a = adopt.get(ver)
            extra = (f"채택률 {a['adoptionRate'] * 100:.1f}% (결정률 {a['decidedRate'] * 100:.1f}%)" if a and a["adoptionRate"] is not None
                     else "결정 없음" if a else "미연결" if rep["b1"]["status"] == "미연결" else "기록 없음")
        if r:
            L.append(f"| {feat} | {ver} | {r['jobs']} | {rate(r['succeeded'], r['jobs'], r['successRate'])} | "
                     f"{rate(r['validationFailCalls'], r['calls'], r['validationFailRate'])} | "
                     f"{rate(r['recoveredJobs'], r['retriedJobs'], r['recoveryRate'])} | "
                     f"{f(r['p95LatencyMs'], 0)}{'' if r['p95LatencyMs'] is None else ' ms'} | {extra} | {'표본 적음' if r['lowSample'] else 'ok'} |")
        else:
            L.append(f"| {feat} | {ver} | - | - | - | - | - | {extra} | 운영 기록 없음 |")
    if not keys:
        L.append("| (운영 기록 없음) | - | 0 | - | - | - | - | - | 표본 없음 |")
    L += ["", f"- B1 채택률: **{rep['b1']['status']}**" + (f" ({rep['b1']['reason']})" if rep["b1"].get("reason") else ""),
          f"- 공고 추출 F1: **{rep['extract']['status']}**", ""]

    # 1. 운영 로그
    L += ["## 1. 운영 로그 (ai_job · ai_call_log)", "",
          f"상태: {rep['ops']['status']}. 한 줄 = 기능 × prompt_version. 성공률은 SUCCEEDED ÷ 전체 작업(진행 중 포함). "
          "검증 실패율은 호출 중 검사기가 거절한 비율이고, 재시도 회복은 첫 응답이 검증에 실패한 작업 중 결국 SUCCEEDED 가 된 비율이다. "
          "캐시 적중(호출 기록 없는 성공)은 호출 지표에서 빠진다.", ""]
    if ops:
        L += ["| 기능 | prompt_version | 작업 | 성공 | 실패 | 진행 중 | 캐시 적중 | 호출 | 검증 실패 | 호출 오류 | 평균 지연 | p95 지연 | 평균 토큰/호출 | 평균 토큰/작업 |",
              "|---|---|---|---|---|---|---|---|---|---|---|---|---|---|"]
        for r in ops:
            L.append(f"| {r['feature']} | {r['promptVersion']} | {r['jobs']}{' (표본 적음)' if r['lowSample'] else ''} | {r['succeeded']} | {r['failed']} | "
                     f"{r['unfinished']} | {r['cacheHits']} | {r['calls']} | {r['validationFailCalls']} | {r['callErrorCalls']} | "
                     f"{f(r['avgLatencyMs'], 0)} | {f(r['p95LatencyMs'], 0)} | {f(r['avgTokensPerCall'], 0)} | {f(r['avgTokensPerJob'], 0)} |")
        L += ["", "실패 코드 분포 (호출 단위 / 최종 실패 작업의 마지막 호출). `검증:` 은 검사기 코드, `호출:` 은 모델 호출 자체의 오류.", "",
              "| 기능 | prompt_version | 호출 단위 | 최종 실패 |", "|---|---|---|---|"]
        for r in ops:
            L.append(f"| {r['feature']} | {r['promptVersion']} | {codes(r['callCodes'])} | {codes(r['finalFailureCodes'])} |")
        bad = [r for r in ops if r.get("succeededWithoutValidatedResult")]
        if bad:
            L += ["", "주의: 성공인데 검증된 결과(ai_result.validated)가 없는 작업이 있다: "
                  + ", ".join(f"{r['feature']}/{r['promptVersion']} {r['succeededWithoutValidatedResult']}건" for r in bad)]
    else:
        L.append("집계할 운영 기록이 없다." if rep["ops"]["status"] in ("기록 없음", "DB 미사용") else f"집계하지 못했다: {rep['ops']['status']}.")
    L.append("")

    # 2. 오프라인 추출 평가
    L += ["## 2. 공고 추출 오프라인 평가 (eval_extract.py 결과)", ""]
    if scores:
        L += ["사람이 만든 정답과 비교한 기술 집합 micro F1. 사전 매칭은 같은 정답에 단순 기술명 매칭을 적용한 기준선이다.", "",
              "| prompt_version | 공고 | 정밀도 | 재현율 | micro F1 | 사전 매칭 F1 | 차이 | 정답 없는 공고 오탐 | 표본 | 파일 |", "|---|---|---|---|---|---|---|---|---|---|"]
        for v, s in scores.items():
            d = s["dictionary"]
            L.append(f"| {v} | {s['postings']} | {s['precision']:.3f} | {s['recall']:.3f} | {s['microF1']:.3f} | "
                     f"{f(d['microF1']) if d else '-'} | {('%+.3f' % s['f1VsDictionary']) if d else '-'} | {f(s['noGoldFalsePositives'])} | "
                     f"{'표본 적음' if s['postings'] < rep['source']['minN'] else 'ok'} | {s['file']} |")
        L.append("")
        for v, s in scores.items():
            if s["confusion"]:
                L.append(f"- {v} 필수·우대 혼동(정답->AI): " + ", ".join(f"{k} {n}" for k, n in s["confusion"].items()))
    else:
        L.append("평가 전: data/eval/extract_score/ 에 eval_extract.py --out 결과가 아직 없다.")
    for a in rep["extract"]["agreements"]:
        L.append(f"- 교차 일치도({a['file']}): 공고 {a['postings']}건, 기술 F1 {f(a['skillF1'])}, 유형 일치율 {f(a['typeAgreement'])}")
    if not rep["extract"]["agreements"]:
        L.append("- 교차 일치도: 평가 전 (`eval_extract.py --agreement --out` 결과 없음)")
    L.append("")

    # 3. WT-04
    a = rep["audit"]
    L += ["## 3. WT-04 자동 검사 (근거 id·삭제 근거)", ""]
    if a["checks"]:
        L += [f"{a['file']} 의 수치 인용. {a['note']}", "", "| 검사 | 건수 | 통과 | 실패 | 실패율 |", "|---|---|---|---|---|"]
        for c in a["checks"]:
            L.append(f"| {c['check']} | {c['n']} | {c['pass']} | {c['fail']} | {rate(c['fail'], c['n'], c['failRate'])} |")
    else:
        L.append(f"인용할 보고서가 없다 ({a['status']}).")
    L.append("")

    # 4. B1
    L += ["## 4. B1 채택률 (경험→역량 추천 → 사용자 수락)", "", f"상태: **{rep['b1']['status']}**"]
    if rep["b1"].get("reason"):
        L.append(f"- {rep['b1']['reason']}")
    if rep["b1"].get("definition"):
        L.append(f"- 정의: {rep['b1']['definition']}")
    if rep["b1"]["rows"]:
        L += ["", "| prompt_version | 추천 | 결정 | 수락 | 채택률 (수락÷결정) | 결정률 (결정÷추천) | 표본 |", "|---|---|---|---|---|---|---|"]
        for r in rep["b1"]["rows"]:
            L.append(f"| {r['promptVersion']} | {r['recommended']} | {r['decided']} | {r['confirmed']} | "
                     f"{rate(r['confirmed'], r['decided'], r['adoptionRate'])} | {rate(r['decided'], r['recommended'], r['decidedRate'])} | "
                     f"{'표본 적음' if r['decided'] < rep['source']['minN'] else 'ok'} |")
    L.append("")

    # 5. 메모
    if rep["notes"]:
        L += ["## 5. 메모·경고", ""] + [f"- {n}" for n in rep["notes"]] + [""]
    return "\n".join(L).rstrip() + "\n"


# ---------------------------------------------------------------- self-test

def fake_db():
    c = sqlite3.connect(":memory:")
    c.executescript("""
    CREATE TABLE users (id INTEGER PRIMARY KEY, login_id TEXT, role TEXT);
    CREATE TABLE ai_job (id INTEGER PRIMARY KEY, owner_id INT, feature TEXT, status TEXT, prompt_version TEXT, created_at TEXT);
    CREATE TABLE ai_call_log (id INTEGER PRIMARY KEY, ai_job_id INT, token_usage INT, latency_ms INT, validation_error TEXT);
    CREATE TABLE ai_result (id INTEGER PRIMARY KEY, ai_job_id INT, validated INT);
    CREATE TABLE skill_recommendation (id INTEGER PRIMARY KEY, ai_job_id INT, decision TEXT);
    INSERT INTO users VALUES (1,'real1','USER'),(2,'test-a','USER'),(3,'admin','ADMIN');
    """)
    jobs = [  # id, owner, feature, status, version, created
        (1, 1, "BRIEFING", "SUCCEEDED", "briefing-v1", "2026-12-01 10:00:00"),   # 한 번에 성공
        (2, 1, "BRIEFING", "SUCCEEDED", "briefing-v1", "2026-12-01 11:00:00"),   # 재시도로 회복
        (3, 1, "BRIEFING", "FAILED", "briefing-v1", "2026-12-02 09:00:00"),      # 두 번 다 검증 실패
        (4, 1, "BRIEFING", "SUCCEEDED", "briefing-v2", "2026-12-03 09:00:00"),
        (5, 1, "BRIEFING", "SUCCEEDED", "briefing-v2", "2026-12-03 10:00:00"),   # 캐시 적중(호출 기록 없음)
        (6, 3, "EXTRACT", "FAILED", "extract-v4", "2026-12-03 12:00:00"),        # 호출 오류
        (7, 2, "BRIEFING", "FAILED", "briefing-v1", "2026-12-03 13:00:00"),      # 테스트 계정
        (8, 1, "COVER_DRAFT", "RUNNING", None, "2026-12-04 08:00:00"),           # 버전 미기록·진행 중
        (9, 1, "POSTING_HELPER", "FAILED", "posting-helper-v1", "2026-12-05 09:00:00"),   # 응답은 통과, 결과 저장 실패
        (10, 1, "POSTING_HELPER", "FAILED", "posting-helper-v1", "2026-12-05 10:00:00"),  # 입력 준비 실패(호출 없음)
    ]
    c.executemany("INSERT INTO ai_job VALUES (?,?,?,?,?,?)", jobs)
    calls = [  # job, tokens, latency, error
        (1, 100, 1000, None),
        (2, 120, 2000, "AI_INVALID_OUTPUT:UNKNOWN_EVIDENCE_ID"), (2, 130, 3000, None),
        (3, 90, 4000, "AI_INVALID_OUTPUT:CLAIM_WITHOUT_EVIDENCE"), (3, 95, 5000, "AI_INVALID_OUTPUT:UNKNOWN_EVIDENCE_ID: CHK-9"),
        (4, 200, 1500, None),
        (6, None, 800, "AI_TIMEOUT"),
        (7, 50, 500, "AI_INVALID_OUTPUT:INVALID_JSON"),
        (9, 150, 1200, None), (9, None, None, "AI_JOB_FAILED"),  # AiJobRunner.fail(jobId, null, null, 코드)
        (10, None, None, "ANALYSIS_INVALIDATED"),
    ]
    c.executemany("INSERT INTO ai_call_log (ai_job_id, token_usage, latency_ms, validation_error) VALUES (?,?,?,?)", calls)
    c.executemany("INSERT INTO ai_result (ai_job_id, validated) VALUES (?,?)", [(1, 1), (2, 1), (4, 1), (5, 1)])
    c.executemany("INSERT INTO skill_recommendation (ai_job_id, decision) VALUES (?,?)",
                  [(4, "ACCEPTED"), (4, "REJECTED"), (4, "ACCEPTED"), (4, "PENDING"), (5, "PENDING")])
    return c


def ns(**kw):
    base = dict(date_from=None, date_to=None, exclude_login=[], min_n=10, score_dir=Path("/nonexistent"), audit_dir=Path("/nonexistent"), score=[])
    base.update(kw)
    return argparse.Namespace(**base)


def self_test():
    db = SqliteDb(fake_db())
    today = date(2026, 12, 4)

    rep = build(ns(), db, today)
    rows = {(r["feature"], r["promptVersion"]): r for r in rep["ops"]["rows"]}
    b1 = rows[("BRIEFING", "briefing-v1")]
    assert (b1["jobs"], b1["succeeded"], b1["failed"]) == (4, 2, 2), b1
    assert b1["successRate"] == 0.5
    # briefing-v1 호출: job1 1 + job2 2 + job3 2 + job7 1 = 6, 검증 실패 = job2 1 + job3 2 + job7 1 = 4
    assert b1["calls"] == 6 and b1["validationFailCalls"] == 4, b1
    assert b1["validationFailRate"] == round(4 / 6, 3)
    assert b1["callCodes"] == {"검증:UNKNOWN_EVIDENCE_ID": 2, "검증:CLAIM_WITHOUT_EVIDENCE": 1, "검증:INVALID_JSON": 1}, b1["callCodes"]
    assert b1["finalFailureCodes"] == {"검증:UNKNOWN_EVIDENCE_ID": 1, "검증:INVALID_JSON": 1}, b1["finalFailureCodes"]
    assert (b1["retriedJobs"], b1["recoveredJobs"], b1["recoveryRate"]) == (3, 1, round(1 / 3, 3)), b1
    assert b1["p95LatencyMs"] == 5000 and b1["avgLatencyMs"] == round((1000 + 2000 + 3000 + 4000 + 5000 + 500) / 6, 1)
    assert b1["avgTokensPerCall"] == round((100 + 120 + 130 + 90 + 95 + 50) / 6, 1)
    assert b1["lowSample"] is True  # 4건 < 10
    v2 = rows[("BRIEFING", "briefing-v2")]  # prompt_version 분리
    assert (v2["jobs"], v2["succeeded"], v2["cacheHits"], v2["calls"]) == (2, 2, 1, 1) and v2["successRate"] == 1.0, v2
    ex = rows[("EXTRACT", "extract-v4")]
    assert ex["callCodes"] == {"호출:AI_TIMEOUT": 1} and ex["validationFailCalls"] == 0 and ex["callErrorCalls"] == 1, ex
    assert ex["recoveryRate"] is None and ex["avgTokensPerCall"] is None  # 토큰 NULL
    nv = rows[("COVER_DRAFT", NO_VERSION)]
    assert nv["unfinished"] == 1 and nv["calls"] == 0 and nv["p95LatencyMs"] is None, nv
    assert rep["b1"]["status"] == "테이블 없음"  # 가짜 DB에는 실제 이름(skill_tag_suggestion)이 없다
    ph = rows[("POSTING_HELPER", "posting-helper-v1")]  # 모델 호출이 아닌 실패 줄은 호출 지표에서 뺀다
    assert (ph["calls"], ph["nonCallFailureRows"], ph["callErrorCalls"], ph["validationFailCalls"]) == (1, 2, 0, 0), ph
    assert ph["callErrorRate"] == 0.0 and ph["callCodes"] == {} and ph["p95LatencyMs"] == 1200, ph
    assert ph["finalFailureCodes"] == {"작업:AI_JOB_FAILED": 1, "작업:ANALYSIS_INVALIDATED": 1}, ph["finalFailureCodes"]

    # 테스트 계정 제외 + 기간
    rep2 = build(ns(exclude_login=["test%"]), db, today)
    assert {(r["feature"], r["promptVersion"]): r for r in rep2["ops"]["rows"]}[("BRIEFING", "briefing-v1")]["jobs"] == 3
    rep3 = build(ns(date_from="2026-12-03", date_to="2026-12-03"), db, today)
    assert sum(r["jobs"] for r in rep3["ops"]["rows"]) == 4 and ("BRIEFING", "briefing-v1") in {(r["feature"], r["promptVersion"]) for r in rep3["ops"]["rows"]}
    assert {r["promptVersion"] for r in rep3["ops"]["rows"] if r["feature"] == "BRIEFING" and r["jobs"]} == {"briefing-v1", "briefing-v2"}

    # B1 연결 (가짜 테이블)
    spec = {**B1_SPEC, "table": "skill_recommendation"}
    ad = adoption(db, db.tables(), spec, None, None, [])
    # 추천 5 · 결정 3(PENDING 2 제외) · 수락 2 → 채택률 2/3, 결정률 3/5
    assert ad["status"] == "연결" and ad["rows"] == [{"promptVersion": "briefing-v2", "recommended": 5, "decided": 3, "confirmed": 2,
                                                     "adoptionRate": pct(2, 3), "decidedRate": 0.6}], ad
    md = render({**rep, "b1": ad})
    assert "| briefing-v2 | 5 | 3 | 2 | 66.7% (2/3) | 60.0% (3/5) |" in md, md
    none = adoption(db, db.tables(), {**spec, "decided_expr": "1 = 0"}, None, None, [])
    assert none["rows"][0]["adoptionRate"] is None and none["rows"][0]["decidedRate"] == 0.0, none  # 결정 0건이면 채택률 없음
    assert adoption(db, db.tables(), {**spec, "table": "nope"}, None, None, [])["status"] == "테이블 없음"
    try:
        adoption(db, db.tables(), {**spec, "decided_expr": "1; DROP TABLE ai_job"}, None, None, [])
        raise AssertionError("위험한 식을 받아들였다")
    except DbError:
        pass

    # score.json 없음 → 평가 전 / 있음
    assert rep["extract"]["status"] == "평가 전" and "평가 전" in render(rep)
    with tempfile.TemporaryDirectory() as tmp:
        sd = Path(tmp)
        score = {"ai": {"postings": 20, "tp": 40, "fp": 10, "fn": 10, "precision": 0.8, "recall": 0.8, "microF1": 0.8,
                        "noGoldFalsePositives": 1, "confusion": {"REQUIRED->REQUIRED": 30}},
                 "dictionary": {"precision": 0.5, "recall": 0.6, "microF1": 0.55}}
        (sd / "score-extract-v4.json").write_text(json.dumps(score), encoding="utf-8")
        (sd / "agreement.json").write_text(json.dumps({"postings": 8, "skillF1": 0.9, "typeAgreement": 0.95}), encoding="utf-8")
        (sd / "broken.json").write_text("{", encoding="utf-8")
        (sd / "other.json").write_text("{}", encoding="utf-8")
        rep4 = build(ns(score_dir=sd), db, today)
        s = rep4["extract"]["scores"]["extract-v4"]
        assert s["microF1"] == 0.8 and s["f1VsDictionary"] == 0.25 and s["dictionary"]["microF1"] == 0.55, s
        assert rep4["extract"]["agreements"][0]["skillF1"] == 0.9
        assert len(rep4["notes"]) == 2, rep4["notes"]  # broken.json·other.json
        md = render(rep4)
        assert "| EXTRACT | extract-v4 | 1 |" in md and "F1 0.800" in md and "+0.250" in md and "표본 적음" in md
        assert json.loads(json.dumps(rep4))["date"] == "2026-12-04"
        # 운영 기록 없이 평가 결과만 있는 버전도 요약에 나온다
        assert "| EXTRACT | extract-v5 |" in render(build(ns(score=[("extract-v5", sd / "score-extract-v4.json")]), None, today))

    # 테이블 없음·컬럼 없음·빈 DB
    empty = sqlite3.connect(":memory:")
    empty.execute("CREATE TABLE users (id INTEGER)")
    r5 = build(ns(), SqliteDb(empty), today)
    assert r5["ops"]["status"] == "테이블 없음" and "테이블 없음: ai_job" in r5["notes"]
    assert "집계하지 못했다" in render(r5)
    half = sqlite3.connect(":memory:")
    half.executescript("CREATE TABLE ai_job (id INTEGER, owner_id INT, feature TEXT, status TEXT, prompt_version TEXT, created_at TEXT);"
                       "CREATE TABLE ai_call_log (id INTEGER, ai_job_id INT, token_usage INT, latency_ms INT, validation_error TEXT);")
    r6 = build(ns(exclude_login=["x%"]), SqliteDb(half), today)  # ai_result·users 없음
    assert r6["ops"]["status"] == "기록 없음" and any("users" in n for n in r6["notes"]) and any("ai_result" in n for n in r6["notes"])
    assert "기록 없음" in render(r6) or "집계할 운영 기록이 없다" in render(r6)

    # WT-04 보고서 파싱 (저장소 보고서가 있으면)
    with tempfile.TemporaryDirectory() as tmp:
        (Path(tmp) / "report-2026-12-01.md").write_text("| 출력 필드 | 1 | 1 | 0 |\n", encoding="utf-8")
        (Path(tmp) / "report-2026-12-03.md").write_text(
            "| 검사 | 건수 | 통과 | 실패 |\n|---|---|---|---|\n| 출력 필드 | 12 | 12 | 0 |\n| 근거 ID 존재·소유권 | 35 | 34 | 1 |\n", encoding="utf-8")
        au = read_audit(tmp)
        assert au["file"] == "report-2026-12-03.md" and au["date"] == "2026-12-03" and au["checks"][1]["fail"] == 1 and au["checks"][1]["failRate"] == round(1 / 35, 3), au
    assert read_audit("/nonexistent")["status"] == "보고서 없음"

    # DB 코드 점검: 비밀번호가 메시지에 새지 않고 SELECT 외는 거부
    try:
        MysqlCli({"DB_URL": "jdbc:mysql://127.0.0.1:3306/x", "DB_USERNAME": "u", "DB_PASSWORD": "secret"}, mysql_path=sys.executable).query("DELETE FROM ai_job")
        raise AssertionError("SELECT 아닌 SQL 을 보냈다")
    except DbError:
        pass
    assert code_of("AI_INVALID_OUTPUT:UNKNOWN_EVIDENCE_ID: CHK-9") == ("검증", "UNKNOWN_EVIDENCE_ID") and code_of("AI_TIMEOUT") == ("호출", "AI_TIMEOUT")
    assert p95([1]) == 1 and p95(list(range(1, 101))) == 95 and p95([]) is None
    print("self-test ok")


# ---------------------------------------------------------------- main

def version_path(text):
    if "=" not in text:
        raise argparse.ArgumentTypeError("VERSION=PATH 형식으로 준다")
    v, p = text.split("=", 1)
    return v, p


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--self-test", action="store_true")
    ap.add_argument("--from", dest="date_from", help="이 날짜(YYYY-MM-DD) 0시 이후 작업만")
    ap.add_argument("--to", dest="date_to", help="이 날짜(YYYY-MM-DD) 끝까지")
    ap.add_argument("--exclude-login", action="append", default=[], metavar="LIKE", help="이 패턴(SQL LIKE, 예 'test%%')의 login_id 계정의 작업은 뺀다. 여러 번 줄 수 있다")
    ap.add_argument("--min-n", type=int, default=MIN_N, help="이보다 적으면 '표본 적음' (기본 10)")
    ap.add_argument("--score-dir", type=Path, default=SCORE_DIR)
    ap.add_argument("--score", action="append", default=[], type=version_path, metavar="VERSION=PATH")
    ap.add_argument("--audit-dir", type=Path, default=AUDIT_DIR)
    ap.add_argument("--out-dir", type=Path, default=OUT_DIR)
    ap.add_argument("--date", help="리포트 날짜(기본 오늘)")
    ap.add_argument("--env", help=".env 경로 (기본: 저장소 루트부터 위로 찾는다)")
    ap.add_argument("--mysql", help="mysql 클라이언트 경로")
    ap.add_argument("--no-db", action="store_true", help="DB 에 접속하지 않는다")
    args = ap.parse_args()
    if args.self_test:
        self_test()
        return
    for d in (args.date_from, args.date_to, args.date):
        if d:
            date.fromisoformat(d)
    for p in args.exclude_login:
        if not re.match(r"^[A-Za-z0-9_%.\-]+$", p):
            ap.error("--exclude-login 은 영문·숫자·_ % . - 만 쓴다")
    for v, p in [(v, p) for v, p in args.score]:
        if not Path(p).is_file():
            ap.error(f"--score 파일이 없다: {p}")
    db, extra = None, []
    if not args.no_db:
        try:
            db = MysqlCli(read_env(args.env), args.mysql)
            db.tables()  # 접속 확인
        except DbError as e:
            extra.append(f"DB 에 접속하지 못해 운영 로그를 건너뜀: {e}")
            db = None
    rep = build(args, db, date.fromisoformat(args.date) if args.date else date.today(), extra)
    args.out_dir.mkdir(parents=True, exist_ok=True)
    stem = f"report-{rep['date']}"
    (args.out_dir / f"{stem}.md").write_text(render(rep), encoding="utf-8")
    (args.out_dir / f"{stem}.json").write_text(json.dumps(rep, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"운영 로그: {rep['ops']['status']} ({sum(r['jobs'] for r in rep['ops']['rows'])}건) · 추출 평가: {rep['extract']['status']}"
          f" · 자동 검사: {rep['audit']['status']} · B1: {rep['b1']['status']}")
    print(f"저장: {args.out_dir / (stem + '.md')} · .json")


if __name__ == "__main__":
    main()
