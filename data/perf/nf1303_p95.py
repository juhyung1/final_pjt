#!/usr/bin/env python3
"""NF1303 p95 측정 스크립트 (WT-03).

요구: 예시 데이터 1,000건에서 목록·검색 API 를 100회 호출해 p95 1초 이내.
표준 라이브러리만 쓴다. 비밀번호는 환경 변수로만 받고 파일에 남기지 않는다.

사용법
  python data/perf/nf1303_p95.py setup     # 측정 계정 만들기(이미 있으면 건너뜀). 시드 SQL 보다 먼저.
                                           # 가입에 이메일 인증이 필요해 MAIL_OUTBOX_DIR 이 있어야 한다(아래).
  python data/perf/nf1303_p95.py           # 측정 (measure 와 같음)

환경 변수
  NF1303_BASE_URL      기본 http://localhost:8080
  MAIL_OUTBOX_DIR      setup 에 필요. 로컬 백엔드가 메일을 쓰는 폴더(백엔드와 같은 값). 인증 번호를 여기서 읽는다
  NF1303_LOGIN_ID      기본 nf1303_perf@example.com (반드시 'nf1303_' 로 시작. 시드·삭제 SQL 이 이 접두사로 계정을 찾는다)
  NF1303_PASSWORD      필수. 8~20자, 영어·숫자·특수문자 포함(가입 규칙). 예시 계정 전용 값을 쓴다(실제 회원 비밀번호 금지)
  NF1303_RUNS          API 마다 측정 횟수. 기본 100
  NF1303_WARMUP        버리는 예열 횟수. 기본 10 (JIT·커넥션 풀·캐시가 데워지게 한다)
  NF1303_THRESHOLD_MS  합격 기준(ms). 기본 1000
  NF1303_MIN_ROWS      측정 전에 확인하는 표별 최소 건수. 기본 1000. 시드가 안 들어갔거나 다른 계정이면 측정하지 않고 멈춘다
  NF1303_OUT           결과 파일 이름 앞부분(확장자 없이). 기본 data/perf/results/nf1303-<시각>
                       .md 와 .csv 두 개가 만들어진다.
"""
import csv
import json
import math
import os
import statistics
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime
from http.cookiejar import CookieJar

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "scripts"))
import signup_mail  # noqa: E402
from server_rules import signup_password_problem  # noqa: E402

BASE_URL = os.environ.get("NF1303_BASE_URL", "http://localhost:8080").rstrip("/")
LOGIN_ID = os.environ.get("NF1303_LOGIN_ID", "nf1303_perf@example.com")
PASSWORD = os.environ.get("NF1303_PASSWORD", "")
RUNS = int(os.environ.get("NF1303_RUNS", "100"))
WARMUP = int(os.environ.get("NF1303_WARMUP", "10"))
THRESHOLD_MS = float(os.environ.get("NF1303_THRESHOLD_MS", "1000"))
MIN_ROWS = int(os.environ.get("NF1303_MIN_ROWS", "1000"))

# (이름, 경로, 로그인 필요, 선정 이유). {skill_id} 는 실행 때 /api/skills 로 찾아 채운다.
CASES = [
    ("postings-keyword", "/api/postings?keyword=Backend&jobRoleId={role_id}&sort=deadline&page=0&size=20", False,
     "공고 검색 기본형. 제목·회사 LIKE '%키워드%'(인덱스 없음) + 직무 필터 + 마감 임박순 + 요구 역량 일괄 조회"),
    ("postings-skill", "/api/postings?skillId={skill_id}&requirementType=REQUIRED&career=NEWCOMER&sort=latest&page=0&size=20", False,
     "기술·경력 필터. posting_requirement 를 EXISTS 로 도는 가장 무거운 필터 조합"),
    ("postings-recommended", "/api/postings?sort=recommended&page=0&size=20", True,
     "추천순(회원). 조건에 맞는 공고를 전부 읽어 메모리에서 점수를 매겨 정렬한 뒤 잘라낸다"),
    ("posts-keyword", "/api/posts?keyword=%EB%A9%B4%EC%A0%91&page=0&size=20", False,
     "게시판 검색. 제목·본문 LIKE + 글마다 댓글 수 서브쿼리"),
    ("experiences-list", "/api/experiences?type=PROJECT&page=0&size=20", True,
     "내 경험 목록(회원). 목록 id 를 뽑은 뒤 경험마다 상세를 다시 조회하는 N+1 구조"),
]


def percentile_nearest_rank(sorted_ms, p):
    """최근접 순위(nearest-rank) 백분위수.

    n 개를 오름차순으로 정렬했을 때 p 백분위수 = sorted[ceil(p/100 * n) - 1] (1부터 센 순위 ceil(p/100*n) 번째 값).
    n=100, p=95 이면 95번째로 빠른 값이다. 보간하지 않으므로 실제로 관측된 값만 나온다.
    """
    if not sorted_ms:
        raise ValueError("측정값이 없다")
    rank = math.ceil(p / 100 * len(sorted_ms))
    return sorted_ms[max(rank, 1) - 1]


class Client:
    def __init__(self):
        self.jar = CookieJar()
        self.opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.jar))

    def cookie(self, name):
        for c in self.jar:
            if c.name == name:
                return c.value
        return None

    def request(self, method, path, body=None, csrf=False):
        headers = {"Accept": "application/json"}
        data = None
        if body is not None:
            data = json.dumps(body).encode("utf-8")
            headers["Content-Type"] = "application/json"
        if csrf:
            token = self.cookie("XSRF-TOKEN")
            if token:
                headers["X-XSRF-TOKEN"] = token
        req = urllib.request.Request(BASE_URL + path, data=data, headers=headers, method=method)
        try:
            with self.opener.open(req, timeout=30) as res:
                return res.status, res.read()
        except urllib.error.HTTPError as e:
            return e.code, e.read()

    def login(self):
        # 세션 + CSRF: GET /api/auth/csrf 로 XSRF-TOKEN 쿠키를 받고, POST 때 같은 값을 X-XSRF-TOKEN 헤더로 보낸다.
        # 로그인 성공 시 서버가 세션 ID 를 바꾸고 XSRF-TOKEN 도 새로 발급하므로 쿠키 항아리가 알아서 갱신한다.
        self.request("GET", "/api/auth/csrf")
        status, body = self.request("POST", "/api/auth/login", {"loginId": LOGIN_ID, "password": PASSWORD}, csrf=True)
        return status, body


def need_password():
    if len(PASSWORD) < 8:
        sys.exit("NF1303_PASSWORD 환경 변수가 필요하다(8자 이상). 예시 계정 전용 값을 쓴다.")
    if not LOGIN_ID.startswith("nf1303_"):
        sys.exit("NF1303_LOGIN_ID 는 'nf1303_' 로 시작해야 한다(시드·삭제 SQL 이 이 접두사로 계정을 찾는다).")


def setup():
    need_password()
    problem = signup_password_problem(PASSWORD)
    if problem:
        sys.exit(f"NF1303_PASSWORD: {problem}")
    outbox = os.environ.get("MAIL_OUTBOX_DIR")
    if not outbox:
        sys.exit("MAIL_OUTBOX_DIR 환경 변수가 필요하다(백엔드와 같은 폴더). 가입 인증 번호를 읽는다.")
    c = Client()
    c.request("GET", "/api/auth/csrf")

    def call(method, path, body, ok=(200, 204)):
        status, raw = c.request(method, path, body, csrf=True)
        if status not in ok:
            sys.exit(f"이메일 인증 실패 HTTP {status}: {raw.decode('utf-8', 'replace')[:200]}")
        return json.loads(raw) if raw else None

    code = signup_mail.request_code(call, outbox, LOGIN_ID)
    if code is None:
        print(f"측정 계정 '{LOGIN_ID}' 가 이미 있다. 그대로 쓴다.")
        return
    signup_mail.confirm_code(call, LOGIN_ID, code)
    status, body = c.request("POST", "/api/users",
                             {"loginId": LOGIN_ID, "password": PASSWORD, "name": "NF1303 측정", "nickname": "nf1303-perf",
                              # 가입 필수 약관 동의(12/21, 서버 TERMS_NOT_AGREED)
                              "agreeTerms": True, "agreePrivacy": True},
                             csrf=True)
    if status == 201:
        print(f"측정 계정 '{LOGIN_ID}' 를 만들었다. 이제 data/perf/nf1303-seed.sql 을 실행한다.")
    elif status == 409:
        print(f"측정 계정 '{LOGIN_ID}' 가 이미 있다. 그대로 쓴다.")
    else:
        sys.exit(f"계정 만들기 실패 HTTP {status}: {body.decode('utf-8', 'replace')[:200]}")


def lookup_ids(c):
    """시드가 넣은 직무·기술 id 를 API 로 찾는다(id 를 고정값으로 박지 않는다)."""
    status, body = c.request("GET", "/api/job-roles")
    role_id = 1
    if status == 200:
        roles = json.loads(body)
        roles = roles.get("content", roles) if isinstance(roles, dict) else roles
        if roles:
            role_id = roles[0]["id"]
    status, body = c.request("GET", "/api/skills?keyword=NF1303-Skill-01")
    skill_id = None
    if status == 200:
        content = json.loads(body).get("content", [])
        if content:
            skill_id = content[0]["id"]
    return role_id, skill_id


def total_of(client, path):
    status, body = client.request("GET", path)
    if not 200 <= status < 300:
        sys.exit(f"HTTP {status}: {path}")
    return json.loads(body).get("totalElements")


def verify_workload(c, anon):
    """시드가 실제로 들어갔는지 확인한다. 비어 있는 목록의 빠른 응답을 합격으로 내지 않으려는 것이다.

    계정을 만들기 전에 시드를 돌렸거나(글·경험은 계정이 있어야 들어간다), 시드와 다른 NF1303_LOGIN_ID 로 로그인했다면
    글·경험 목록이 비어 있어 숫자가 의미 없다. 그런 경우 결과 파일을 만들지 않고 멈춘다.
    """
    checks = [
        # 시드는 공고 50건을 마감 지난 것으로 넣는다. 기본 검색은 마감 공고를 빼므로(950건) includeExpired=true 로 전부 센다.
        ("공고 전체", anon, "/api/postings?includeExpired=true&page=0&size=1"),
        ("시드 게시글('[NF1303]')", anon, "/api/posts?keyword=%5BNF1303%5D&page=0&size=1"),
        ("측정 계정의 경험", c, "/api/experiences?page=0&size=1"),
    ]
    for label, client, path in checks:
        total = total_of(client, path)
        if total is None or total < MIN_ROWS:
            sys.exit(f"시드 확인 실패: {label} {total}건 < {MIN_ROWS}건. 측정 계정을 먼저 만들고(setup) "
                     f"data/perf/nf1303-seed.sql 을 같은 계정(NF1303_LOGIN_ID)으로 실행한 뒤 다시 측정한다.")


def measure_case(c, name, path):
    # 예열은 기록하지 않고, 실패(2xx 아님)가 나오면 숫자가 의미 없으므로 바로 멈춘다.
    for _ in range(WARMUP):
        status, _body = c.request("GET", path)
        if not 200 <= status < 300:
            sys.exit(f"[{name}] 예열 중 HTTP {status}. 서버·시드·계정을 확인한다: {path}")
    times, total = [], None
    for _ in range(RUNS):
        t0 = time.perf_counter()
        status, body = c.request("GET", path)
        elapsed = (time.perf_counter() - t0) * 1000  # 본문을 다 받은 시점까지(ms)
        if not 200 <= status < 300:
            sys.exit(f"[{name}] HTTP {status}: {path}")
        times.append(elapsed)
        if total is None:
            total = json.loads(body).get("totalElements")
    return times, total


def measure():
    need_password()
    c = Client()
    status, body = c.login()
    if status != 200:
        sys.exit(f"로그인 실패 HTTP {status}. 'setup' 을 먼저 실행했는지, 비밀번호가 같은지 본다.")
    anon = Client()  # 로그인하지 않은 클라이언트. 공개 API 는 세션 쿠키 없이 재야 인증 조회 비용이 안 섞인다.
    role_id, skill_id = lookup_ids(c)
    if skill_id is None:
        sys.exit("시드 기술(NF1303-Skill-01)을 못 찾았다. data/perf/nf1303-seed.sql 을 먼저 실행한다.")
    verify_workload(c, anon)

    rows = []
    for name, path, auth, why in CASES:
        path = path.format(role_id=role_id, skill_id=skill_id)
        client = c if auth else anon
        times, total = measure_case(client, name, path)
        if not total:
            sys.exit(f"[{name}] 조건에 맞는 결과가 0건이다. 빈 목록의 응답 시간은 기록하지 않는다: {path}")
        s = sorted(times)
        p95 = percentile_nearest_rank(s, 95)
        rows.append({
            "api": name, "path": path, "auth": "회원" if auth else "공개", "total": total, "n": len(s),
            "min": s[0], "avg": statistics.fmean(s), "p50": percentile_nearest_rank(s, 50),
            "p95": p95, "max": s[-1], "pass": p95 <= THRESHOLD_MS, "why": why,
        })
        print(f"{name:22s} n={len(s)} total={total} min={s[0]:.1f} avg={statistics.fmean(s):.1f} "
              f"p50={rows[-1]['p50']:.1f} p95={p95:.1f} max={s[-1]:.1f} ms  "
              f"{'PASS' if rows[-1]['pass'] else 'FAIL'}")

    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    out = os.environ.get("NF1303_OUT") or os.path.join("data", "perf", "results", f"nf1303-{stamp}")
    os.makedirs(os.path.dirname(out) or ".", exist_ok=True)
    write_csv(out + ".csv", rows)
    write_md(out + ".md", rows, stamp)
    print(f"결과: {out}.md , {out}.csv")
    sys.exit(0 if all(r["pass"] for r in rows) else 1)


def write_csv(path, rows):
    cols = ["api", "path", "auth", "total", "n", "min", "avg", "p50", "p95", "max", "pass"]
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(cols)
        for r in rows:
            w.writerow([f"{r[k]:.1f}" if isinstance(r[k], float) else r[k] for k in cols])


def write_md(path, rows, stamp):
    lines = [
        f"# NF1303 p95 측정 결과 ({stamp})", "",
        f"- 대상: {BASE_URL} · 계정: {LOGIN_ID} · 예열 {WARMUP}회 버림 · API 마다 {RUNS}회 측정 · 합격 기준 p95 <= {THRESHOLD_MS:.0f} ms",
        "- p95 는 최근접 순위(nearest-rank): 오름차순 정렬 뒤 ceil(0.95 x n) 번째 값. 시간은 요청 전송부터 본문 수신 완료까지(ms).", "",
        "| API | 접근 | 조건 총 건수 | n | min | avg | p50 | p95 | max | 판정 |",
        "|---|---|---|---|---|---|---|---|---|---|",
    ]
    for r in rows:
        lines.append(f"| `{r['path']}` | {r['auth']} | {r['total']} | {r['n']} | {r['min']:.1f} | {r['avg']:.1f} | "
                     f"{r['p50']:.1f} | {r['p95']:.1f} | {r['max']:.1f} | {'통과' if r['pass'] else '실패'} |")
    lines += ["", f"전체 판정: {'통과' if all(r['pass'] for r in rows) else '실패'}", ""]
    with open(path, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "measure"
    if cmd == "setup":
        setup()
    elif cmd == "measure":
        measure()
    else:
        sys.exit("사용법: nf1303_p95.py [setup|measure]")
