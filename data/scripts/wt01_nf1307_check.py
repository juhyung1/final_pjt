#!/usr/bin/env python
"""NF1307 비밀 값 노출 점검 3건 재실행 스크립트 (WT-01).

점검: (1) 저장소 추적 파일에 .env 비밀 값·키 패턴이 없는지와 .env 미추적, (2) 백엔드 로그에 비밀 값·테스트 비밀번호 평문이 없는지,
(3) DB users.password_hash 가 BCrypt 인지.

실행(저장소 루트에서):
  python -I data/scripts/wt01_nf1307_check.py --log backend.log [--log other.log] [--db <DB 이름>] [--host H] [--port P]
  테스트 회원 비밀번호는 환경 변수 WT_TEST_PASSWORDS (쉼표로 여러 개) 로 준다. 인자로 주면 프로세스 목록에 남아서 환경 변수를 권장한다.
  DB 접속은 저장소 루트 .env 의 DB_URL(호스트·포트·DB 이름)과 DB_USERNAME·DB_PASSWORD 를 쓰고(--host·--port·--db 로 바꿀 수 있음) mysql 클라이언트(--mysql 또는 PATH)로 조회한다.
  테스트 회원 비밀번호를 주지 않으면 로그 검사는 통과가 아니라 미완료로 본다.

출력은 건수와 통과 여부뿐이다. .env 값·비밀번호·해시 자체는 절대 출력하지 않는다. 저장소 파일은 읽기만 한다.
종료 코드: 모두 통과 0, 실패가 있으면 1, 실행 못 한 검사가 있으면 2.
"""
import argparse
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

SECRET_KEY = re.compile(r"KEY|SECRET|PASSWORD|TOKEN|CLIENT_ID", re.I)  # 이름에 이게 들어간 .env 항목만 비밀 값으로 본다(주소·사용자 이름은 참고용)
MIN_SECRET_LEN = 8  # 이보다 짧은 .env 값(포트·짧은 이름 등)은 우연히 겹치기 쉬워 제외하고 몇 개 뺐는지만 알린다.
KEY_PATTERNS = {
    "sk-": re.compile(rb"sk-[A-Za-z0-9_-]{20,}"),
    "ghp_": re.compile(rb"ghp_[A-Za-z0-9]{20,}"),
    "AKIA": re.compile(rb"AKIA[0-9A-Z]{16}"),
    "PRIVATE KEY": re.compile(rb"-----BEGIN [A-Z ]*PRIVATE KEY"),
}
BCRYPT = re.compile(r"^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$")


def load_env(path: Path) -> dict:
    values = {}
    if not path.is_file():
        return values
    for line in path.read_text(encoding="utf-8", errors="replace").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        value = value.strip().strip('"').strip("'")
        if value:
            values[key.strip()] = value
    return values


def secrets_of(env: dict):
    usable = {k: v for k, v in env.items() if len(v) >= MIN_SECRET_LEN and SECRET_KEY.search(k)}
    return usable, len(env) - len(usable)


def check_repo(repo: Path, env: dict):
    tracked = subprocess.run(["git", "-C", str(repo), "ls-files", "-z"], capture_output=True, check=True).stdout
    files = [f for f in tracked.decode("utf-8", errors="replace").split("\0") if f]
    usable, skipped = secrets_of(env)
    value_hits = 0
    value_files = set()
    hit_keys = {}
    info_hits = {}
    pattern_hits = {name: 0 for name in KEY_PATTERNS}
    scanned = 0
    needles = {k: v.encode() for k, v in usable.items()}
    info_needles = {k: v.encode() for k, v in env.items() if k not in usable and len(v) >= MIN_SECRET_LEN}
    for rel in files:
        p = repo / rel
        try:
            data = p.read_bytes()
        except OSError:
            continue
        if b"\0" in data[:4096]:
            continue  # 바이너리
        scanned += 1
        for key, needle in needles.items():
            if needle in data:
                value_hits += 1
                value_files.add(rel)
                hit_keys.setdefault(key, []).append(rel)
        for key, needle in info_needles.items():
            if needle in data:
                info_hits.setdefault(key, []).append(rel)
        for name, pat in KEY_PATTERNS.items():
            if pat.search(data):
                pattern_hits[name] += 1
    tracked_env = [f for f in files if f == ".env" or f.endswith("/.env")]
    ignored = subprocess.run(["git", "-C", str(repo), "check-ignore", "-q", ".env"]).returncode == 0
    ok = value_hits == 0 and not any(pattern_hits.values()) and not tracked_env and ignored
    print(f"[1] 저장소 검사: 추적 파일 {len(files)}개 (텍스트 {scanned}개 읽음)")
    print(f"    .env 비밀 값 {len(usable)}개 검색(이름에 KEY·SECRET·PASSWORD·TOKEN·CLIENT_ID 가 든 항목, 8자 이상) → 값이 들어 있는 (값, 파일) 쌍 {value_hits}건, 파일 {len(value_files)}개")
    for key, rels in hit_keys.items():
        print(f"      걸린 항목 이름 {key}: {', '.join(rels[:5])}")
    if info_hits:
        print("    참고(비밀 아님: 주소·사용자 이름 등) 겹친 항목: " + "; ".join(f"{k} {len(v)}개 파일" for k, v in info_hits.items()))
    print("    키 패턴 파일 수: " + ", ".join(f"{n} {c}" for n, c in pattern_hits.items()))
    print(f"    .env 추적 여부: {'추적됨(문제)' if tracked_env else '추적 안 됨'}, git check-ignore: {'무시됨' if ignored else '무시 안 됨(문제)'}")
    print(f"    결과: {'통과' if ok else '실패'}")
    return ok


def check_logs(logs, env: dict, passwords):
    usable, skipped = secrets_of(env)
    needles = {f"env:{k}": v for k, v in usable.items()}
    for i, pw in enumerate(passwords):
        needles[f"test-pw:{i + 1}"] = pw
    if not logs:
        print("[2] 로그 검사: --log 로 파일을 주지 않아 실행하지 않음")
        return None
    total_hits = 0
    pattern_hits = 0
    read = 0
    missing = []
    for log in logs:
        p = Path(log)
        if not p.is_file():
            # 없는 파일이 있어도 나머지 로그는 끝까지 본다. 이미 찾은 평문이 미완료에 가려지지 않게 한다.
            missing.append(p.name)
            continue
        data = p.read_bytes()
        read += 1
        for name, needle in needles.items():
            if needle.encode() in data:
                total_hits += 1
        for pat in KEY_PATTERNS.values():
            if pat.search(data):
                pattern_hits += 1
    ok = total_hits == 0 and pattern_hits == 0
    print(f"[2] 로그 검사: 로그 {read}개, 검색 값 {len(needles)}개(.env {len(usable)}개 + 테스트 비밀번호 {len(passwords)}개, 짧은 .env 값 {skipped}개 제외)")
    print(f"    평문이 들어 있는 (값, 로그) 쌍 {total_hits}건, 키 패턴 {pattern_hits}건")
    if missing:
        print(f"    로그 파일 없음 {len(missing)}개: {', '.join(missing)}")
    if not ok:
        # 찾은 노출이 있으면 다른 입력이 빠졌어도 실패가 먼저다.
        print("    결과: 실패")
        return False
    if missing or read == 0:
        print("    결과: 미완료(없는 로그 파일이 있어 전부 검사하지 못함)")
        return None
    if not passwords:
        # 시나리오 WT01-NF1307-02 는 테스트 회원 비밀번호 평문 검사가 핵심이라, 비밀번호 없이 통과로 보지 않는다.
        print("    결과: 미완료(테스트 회원 비밀번호를 WT_TEST_PASSWORDS 나 --password 로 주지 않아 그 평문은 검사하지 못함)")
        return None
    print("    결과: 통과")
    return True


def db_endpoint(env: dict, host: str, port: str, db: str):
    """앱과 같은 DB 를 보도록 .env 의 DB_URL(jdbc:mysql://호스트:포트/DB)에서 주소를 읽는다. 인자로 준 값이 우선이다."""
    m = re.match(r"jdbc:mysql://([^/:?]+)(?::(\d+))?/([^?]+)", env.get("DB_URL", ""))
    url_host, url_port, url_db = (m.group(1), m.group(2) or "3306", m.group(3)) if m else ("127.0.0.1", "3306", "")
    return host or url_host, port or url_port, db or url_db


def check_db(env: dict, db: str, mysql: str, host: str = "", port: str = ""):
    user, pw = env.get("DB_USERNAME"), env.get("DB_PASSWORD")
    exe = mysql or shutil.which("mysql")
    host, port, db = db_endpoint(env, host, port, db)
    if not (user and pw and exe and db):
        print("[3] DB 검사: DB_USERNAME·DB_PASSWORD·mysql·DB 이름(--db 또는 DB_URL) 중 빠진 것이 있어 실행하지 않음")
        return None
    fd, cfg = tempfile.mkstemp(suffix=".cnf")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write(f'[client]\nuser={user}\npassword="{pw}"\nhost={host}\nport={port}\n')
        out = subprocess.run(
            [exe, f"--defaults-extra-file={cfg}", "-N", "-B", db, "-e", "SELECT status, password_hash FROM users"],
            capture_output=True, text=True,
        )
    finally:
        os.remove(cfg)
    if out.returncode != 0:
        print(f"[3] DB 검사: 조회 실패(접속 {host}:{port}, DB 이름 확인)")
        return None
    # 탈퇴(WithdrawalService)는 행을 남기고 status='WITHDRAWN', password_hash='' 로 지운다. 이건 정상이라 따로 센다.
    # 그 밖의 빈 문자열 해시는 한 행으로 세어 평문 의심으로 본다(password_hash 는 NOT NULL 이지만 빈 문자열은 들어갈 수 있다).
    rows = [line.split("\t", 1) for line in out.stdout.splitlines()]
    rows = [(r[0], r[1] if len(r) > 1 else "") for r in rows]
    wiped = sum(1 for status, h in rows if status == "WITHDRAWN" and h == "")
    checked = [h for status, h in rows if not (status == "WITHDRAWN" and h == "")]
    good = sum(1 for h in checked if len(h) == 60 and BCRYPT.match(h))
    bad = len(checked) - good
    ok = len(checked) > 0 and bad == 0
    print(f"[3] DB users.password_hash: {len(rows)}행 중 탈퇴로 지운 행 {wiped}개 제외 {len(checked)}행, BCrypt($2a/$2b/$2y, 60자) {good}행, 평문 의심 {bad}행")
    print(f"    결과: {'통과' if ok else ('실패' if checked else '확인할 행이 없음')}")
    return ok if checked else None


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description="NF1307 점검 3건")
    parser.add_argument("--repo", default=str(Path(__file__).resolve().parents[2]), help="저장소 루트(기본: 이 파일 기준 두 단계 위)")
    parser.add_argument("--log", action="append", default=[], help="백엔드 로그 파일(여러 번 가능)")
    parser.add_argument("--db", default="", help="users 를 조회할 DB 이름(기본: .env DB_URL 의 DB)")
    parser.add_argument("--host", default="", help="DB 호스트(기본: .env DB_URL)")
    parser.add_argument("--port", default="", help="DB 포트(기본: .env DB_URL, 없으면 3306)")
    parser.add_argument("--mysql", default="", help="mysql 클라이언트 경로(기본: PATH)")
    parser.add_argument("--password", action="append", default=[], help="테스트 비밀번호(가능하면 환경 변수 WT_TEST_PASSWORDS 사용)")
    args = parser.parse_args()

    repo = Path(args.repo)
    env = load_env(repo / ".env")
    passwords = [p for p in os.environ.get("WT_TEST_PASSWORDS", "").split(",") if p] + args.password
    print(f"NF1307 점검 (저장소 {repo.name}, .env 값 {len(env)}개 읽음, 테스트 비밀번호 {len(passwords)}개)")
    results = [check_repo(repo, env), check_logs(args.log, env, passwords), check_db(env, args.db, args.mysql, args.host, args.port)]
    if any(r is False for r in results):
        print("종합: 실패 있음")
        sys.exit(1)
    if any(r is None for r in results):
        print("종합: 미완료(실행 못 한 검사가 있어 통과로 보지 않음)")
        sys.exit(2)
    print("종합: 3건 모두 통과")


if __name__ == "__main__":
    main()
