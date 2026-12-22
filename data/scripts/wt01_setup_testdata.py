#!/usr/bin/env python
"""WT-01 최종 기능 테스트(12/15) 데이터 준비 스크립트.

테스트 회원 5명과 이 회원들이 가져야 할 데이터(경험·체크아웃·실험·챌린지 참여와 인증·팔로우·관심 공고·지원 상태·일정)를
실행 중인 백엔드의 공개 API로 한 번에 만든다. DB를 새로 만들어도 같은 상태로 다시 만들 수 있게 하려는 것이다.
API로 만들 수 없는 두 가지(운영자 역할, 끝난 챌린지의 기간)만 SQL로 한다(아래 SQL_REASONS).

실행(저장소 루트에서, 백엔드가 떠 있는 상태):
  export WT_TEST_PASSWORD='<테스트 회원 비밀번호, 8~20자·영어 대문자·소문자·숫자·특수문자 포함(가입 규칙)>'
  python -I data/scripts/wt01_setup_testdata.py --dry-run                  # 할 일만 출력(서버·DB에 아무것도 안 함)
  python -I data/scripts/wt01_setup_testdata.py --db <백엔드가 쓰는 DB 이름>  # 실제 실행

회원 아이디는 <접두사>_<역할>@example.com 이다. 가입에 이메일 인증 번호가 필요해(12/22 이메일 가입), 백엔드를
MAIL_OUTBOX_DIR 로 띄우고(APP_BASE_URL 은 localhost) 같은 폴더를 --mail-outbox 로 준다(환경 변수 MAIL_OUTBOX_DIR 도 된다).

옵션: --base-url(기본 http://localhost:8080) --mail-outbox --prefix(기본 wt15) --db --container(기본 jobslab-mysql) --docker
  --db 를 안 주면 저장소 루트 .env 의 DB_URL 에서 DB 이름만 읽는다(다른 값은 읽지도 출력하지도 않는다).
  백엔드가 보는 DB 와 --db 가 같아야 한다. 어긋나면 SQL 단계의 행 수 검사에서 멈춘다.

안전 규칙:
  - 비밀번호는 환경 변수 WT_TEST_PASSWORD 에서만 읽고 출력하지 않는다. .env 의 다른 값은 읽지 않는다.
  - AI 기능(분석 브리핑·실험 제안·회고 코칭·공고 추출·역량 추천)은 호출하지 않는다. AI 시나리오는 수동으로 한다.
  - 평가용(EVAL) 공고는 쓰지 않는다. 공고가 필요한 단계는 조정용(TUNE) 공고 id 만 쓰고, 실행 전에 DB 의 eval_split 으로 확인한다.
  - 같은 접두사 계정이 하나라도 있으면 아무것도 만들지 않고 멈춘다(두 번 실행해도 중복되지 않는다).
    중간에 실패했다면 다른 --prefix 로 다시 하거나 DB 를 새로 만든다. 이어 하기는 지원하지 않는다.

종료 코드: 성공 0, 사전 점검 실패(비밀번호 없음·계정 이미 있음·서버/DB 연결 불가) 2, 실행 중 오류 1.
"""
import argparse
import http.cookiejar
import json
import os
import re
import shutil
import subprocess
import sys
import urllib.error
import urllib.parse
import urllib.request
import uuid
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

# python -I 는 스크립트 폴더를 import 경로에 넣지 않는다.
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import signup_mail  # noqa: E402

KST = timezone(timedelta(hours=9))
REPO = Path(__file__).resolve().parents[2]
DOCKER_FALLBACK = r"C:\Program Files\Docker\Docker\resources\bin\docker.exe"

# 조정용(TUNE) 공고 id. 시트 1.1 의 목록(2·3·4·7·10·12·13·17·18·19) 중 일부. 실행 전에 DB 로 eval_split='TUNE' 인지 확인한다.
TUNE_POSTINGS = {"scrap": [2, 3, 4], "applications": {2: "APPLIED", 3: "PLANNED", 4: "INTERVIEW"}, "schedule": 7}

# API 로 할 수 없어 SQL 로 하는 것과 이유.
SQL_REASONS = [
    "운영자 역할: 회원가입 API 는 항상 일반 회원(USER)을 만든다. 역할을 바꾸는 API 는 운영자만 쓸 수 있어 첫 운영자는 DB 로만 만든다(시트 1.2와 같은 방식).",
    "끝난 챌린지: 끝난 챌린지에는 참여도 인증도 API 로 할 수 없다(409 CHALLENGE_ENDED·CHALLENGE_NOT_ONGOING). "
    "진행 중일 때 API 로 참여·인증한 뒤 챌린지의 종료일만 SQL 로 과거로 옮긴다.",
]


class Fail(Exception):
    pass


def signup_password_problem(pw):
    """가입(POST /api/users) 비밀번호 규칙(서버 PasswordRule 과 같다). 어긋나면 이유, 맞으면 빈 문자열.
    8~20자, 영어 대문자·소문자·숫자·특수문자 각 1개 이상, 공백 뺀 ASCII 글자(0x21~0x7E)만."""
    if not all(0x21 <= ord(c) <= 0x7E for c in pw):
        return "영어·숫자·특수문자만 쓸 수 있어요(한글·공백·이모지 불가)"
    if not 8 <= len(pw) <= 20:
        return "8자 이상 20자 이하여야 해요"
    if not (any("A" <= c <= "Z" for c in pw) and any("a" <= c <= "z" for c in pw)):
        return "영어 대문자·소문자가 하나 이상씩 있어야 해요"
    if not any("0" <= c <= "9" for c in pw):
        return "숫자가 하나 이상 있어야 해요"
    if not any(not c.isalnum() for c in pw):
        return "특수문자가 하나 이상 있어야 해요"
    return ""


class ApiError(Exception):
    def __init__(self, status, code, message):
        super().__init__(f"{status} {code}: {message}")
        self.status, self.code = status, code


def today_kst():
    return datetime.now(KST).date()


def d(offset):
    """오늘 기준 날짜 문자열. 음수는 과거."""
    return (today_kst() + timedelta(days=offset)).isoformat()


# ---------------------------------------------------------------- HTTP

class Client:
    """세션 쿠키 + XSRF 헤더를 처리하는 작은 HTTP 클라이언트(회원 한 명당 하나)."""

    def __init__(self, base, name, dry):
        self.base, self.name, self.dry = base.rstrip("/"), name, dry
        self.jar = http.cookiejar.CookieJar()
        self.opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.jar))

    def _xsrf(self):
        for c in self.jar:
            if c.name == "XSRF-TOKEN":
                return c.value
        return None

    def call(self, method, path, body=None, headers=None, multipart=None, ok=(200, 201, 204)):
        if self.dry:
            return DryResult()
        url = self.base + path
        hdr = {"Accept": "application/json"}
        data = None
        if multipart is not None:
            boundary = "wt" + uuid.uuid4().hex
            parts = []
            for k, v in multipart.items():
                parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n')
            data = ("".join(parts) + f"--{boundary}--\r\n").encode("utf-8")
            hdr["Content-Type"] = f"multipart/form-data; boundary={boundary}"
        elif body is not None:
            data = json.dumps(body, ensure_ascii=False).encode("utf-8")
            hdr["Content-Type"] = "application/json"
        if method != "GET":
            if self._xsrf() is None:
                self._fetch_csrf()
            hdr["X-XSRF-TOKEN"] = self._xsrf() or ""
        hdr.update(headers or {})
        req = urllib.request.Request(url, data=data, method=method, headers=hdr)
        try:
            with self.opener.open(req, timeout=30) as res:
                status, raw = res.status, res.read()
        except urllib.error.HTTPError as e:
            status, raw = e.code, e.read()
        except urllib.error.URLError as e:
            raise Fail(f"서버에 연결하지 못했어요({self.base}): {e.reason}")
        payload = json.loads(raw.decode("utf-8")) if raw else None
        if status not in ok:
            code = payload.get("code", "") if isinstance(payload, dict) else ""
            msg = payload.get("message", "") if isinstance(payload, dict) else ""
            raise ApiError(status, code, msg)
        return payload

    def _fetch_csrf(self):
        self.call("GET", "/api/auth/csrf")


class DryResult(dict):
    """--dry-run 에서 API 응답 대신 쓰는 값. id 등 어떤 칸을 읽어도 0 이 나온다."""

    def __missing__(self, key):
        return 0

    def get(self, key, default=0):
        return 0


# ---------------------------------------------------------------- SQL

class Sql:
    def __init__(self, dry, container, db, docker):
        self.dry, self.container, self.db, self.docker = dry, container, db, docker

    def run(self, sql):
        if self.dry:
            return []
        cmd = [self.docker, "exec", "-i", self.container, "sh", "-c",
               f'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" -N -B {self.db}']
        p = subprocess.run(cmd, input=("SET NAMES utf8mb4;" + chr(10) + sql).encode("utf-8"), capture_output=True)
        err = "\n".join(l for l in p.stderr.decode("utf-8", "replace").splitlines()
                        if l.strip() and "Using a password" not in l)
        if p.returncode != 0:
            raise Fail(f"SQL 실행 실패(컨테이너 {self.container}, DB {self.db}): {err or '출력 없음'}")
        return [line.split("\t") for line in p.stdout.decode("utf-8", "replace").splitlines() if line.strip()]

    def scalar(self, sql):
        rows = self.run(sql)
        return rows[-1][0] if rows else None


def find_docker(arg):
    if arg:
        return arg
    return shutil.which("docker") or (DOCKER_FALLBACK if Path(DOCKER_FALLBACK).is_file() else "docker")


def db_name_from_env():
    """저장소 루트 .env 의 DB_URL 에서 DB 이름만 읽는다. 다른 값은 읽지 않는다."""
    env = REPO / ".env"
    if not env.is_file():
        return None
    for line in env.read_text(encoding="utf-8", errors="replace").splitlines():
        if line.startswith("DB_URL="):
            m = re.search(r"/([A-Za-z0-9_]+)(\?|$)", line.partition("=")[2].strip().strip('"').strip("'"))
            return m.group(1) if m else None
    return None


# ---------------------------------------------------------------- 시나리오

class Setup:
    def __init__(self, a, password, sql):
        self.a, self.pw, self.sql, self.dry = a, password, sql, a.dry_run
        self.p = a.prefix
        self.ids = {}       # 계정 이름 -> user id
        self.clients = {}
        self.counts = {}    # 요약용
        self.problems = []

    def count(self, key, n=1):
        self.counts[key] = self.counts.get(key, 0) + n

    def login_id(self, role):
        return f"{self.p}_{role}@example.com"

    def client(self, role):
        if role not in self.clients:
            self.clients[role] = Client(self.a.base_url, role, self.dry)
        return self.clients[role]

    # --- 회원
    def register_all(self):
        out = {"main": "주계정", "other": "다른회원", "empty": "기록없는회원", "target": "멘토부여대상", "admin": "운영자"}
        for role, nick in out.items():
            c = self.client(role)
            c._fetch_csrf()
            if not self.dry:
                self.verify_email(c, self.login_id(role))
            r = c.call("POST", "/api/users", {"loginId": self.login_id(role), "password": self.pw,
                                              "name": f"테스트{nick}", "nickname": f"{self.p}_{nick}",
                                              # 가입 필수 약관 동의(12/21, 서버 TERMS_NOT_AGREED)
                                              "agreeTerms": True, "agreePrivacy": True})
            self.ids[role] = r["id"]
            self.count("회원")
            print(f"  회원 {self.login_id(role)} 가입 (id {r['id']})")

    def verify_email(self, c, email):
        try:
            code = signup_mail.request_code(c.call, self.a.mail_outbox, email)
        except RuntimeError as e:
            raise Fail(str(e))
        if code is None:
            raise Fail(f"{email} 은 이미 가입돼 있어요(--db 가 백엔드가 쓰는 DB 인지 확인하세요).")
        signup_mail.confirm_code(c.call, email, code)

    def login(self, role):
        c = self.client(role)
        c._fetch_csrf()
        c.call("POST", "/api/auth/login", {"loginId": self.login_id(role), "password": self.pw})

    def promote_admin(self):
        lid = self.login_id("admin")
        print(f"  SQL: users.role = ADMIN ({lid}) — 이유: {SQL_REASONS[0].split(':')[0]}은 API 로 못 한다")
        rows = self.sql.run(f"UPDATE users SET role='ADMIN' WHERE login_id='{lid}' AND role='USER';\nSELECT ROW_COUNT();")
        if not self.dry and (not rows or rows[-1][0] != "1"):
            raise Fail("운영자 역할을 올리지 못했어요(행 수 1이 아님). 백엔드가 쓰는 DB 와 --db 가 같은지 확인하세요.")

    # --- 직무·역량
    def role_competencies(self, role_id):
        if self.dry:
            return list(range(1, 9))
        r = Client(self.a.base_url, "anon", False).call("GET", f"/api/job-roles/{role_id}")
        return [c["id"] for c in r["competencies"]]

    # --- 주계정 기록
    def main_records(self):
        c = self.client("main")
        self.login("main")
        c.call("PUT", "/api/users/me/profile", {"weeklyMinutes": 300, "exploreGoal": "COMPARE"})
        # 관심 직무는 일부러 비워 둔다: 시트 1.2 '관심 직무 미설정(추천순 안내 확인용)'. 설정 뒤 상태는 화면에서 직접 만든다.
        be, fe = self.role_competencies(1), self.role_competencies(2)
        # (경과일, 종류, 할 일, 태그할 역량 3개)
        exps = [
            (12, "CLASS", "백엔드 수업에서 REST API 설계 실습", [(be[0], 1), (be[1], 1)]),
            (10, "PROJECT", "팀 프로젝트 서버 API와 DB 연동 구현", [(be[0], 2), (be[3], 1), (be[2], 1)]),
            (8, "ASSIGNMENT", "SQL 과제: 조인과 인덱스 정리", [(be[3], 2)]),
            (6, "SELF", "프론트 화면 구현 연습(컴포넌트 분리)", [(fe[0], 1), (fe[1 % len(fe)], 1)]),
            (4, "PROJECT", "프론트 프로젝트 화면 설계와 구현", [(fe[0], 2), (fe[2 % len(fe)], 1)]),
            (2, "SELF", "애플리케이션 테스트 케이스 작성", [(be[5], 1)]),
            (1, "CLASS", "배포 실습: 서버 환경 구성", [(be[6], 1), (be[4], 1)]),
        ]
        eids = []
        for off, typ, task, tags in exps:
            r = c.call("POST", "/api/experiences", {"doneDate": d(-off), "type": typ, "task": task,
                       "competencies": [{"competencyId": cid, "level": lv} for cid, lv in tags]})
            eids.append(r["id"])
            self.count("경험")
        print(f"  경험 {len(eids)}건")
        # 체크아웃: 같은 날 2건(경과 3일) 포함 과거 8건 + 미래 1건(오늘+2). 챌린지 인증 개수 계산에 쓰므로 순서를 바꾸지 말 것.
        past = [1, 2, 3, 3, 5, 7, 9, 11]
        reasons = ["VOLUNTEER", "ASSIGNED", "REQUIRED", "OTHER"]
        self.checkins = []
        for i, off in enumerate(past):
            r = c.call("POST", "/api/checkins", {"experienceId": eids[i % len(eids)], "jobRoleId": 1 if i % 3 else 2,
                       "reason": reasons[i % 4], "retryIntent": 3 + i % 3, "immersion": 2 + i % 4,
                       "difficulty": "보통", "doneDate": d(-off)})
            self.checkins.append(r["id"])
            self.count("체크아웃")
        r = c.call("POST", "/api/checkins", {"experienceId": eids[0], "jobRoleId": 1, "reason": "VOLUNTEER",
                   "retryIntent": 4, "immersion": 4, "difficulty": "쉬움", "doneDate": d(2)})
        self.count("체크아웃")
        self.future_checkin = r["id"]
        print(f"  체크아웃 {len(past)}건(같은 날 2건 포함) + 미래 1건(+2일)")
        # 분석 1건(경험·체크아웃 기간 전체). 4분면은 직무 2개 이상(백엔드·프론트엔드) 점수가 나오게 두 직무 역량을 태그했다.
        c.call("POST", "/api/analyses", {"periodStart": d(-13), "periodEnd": d(0)},
               headers={"Idempotency-Key": f"{self.p}-main-analysis"})
        self.count("분석(비AI)")
        # 실험: 완료 2·진행 중 1·중단 1·계획 1. 완료 시각이 오늘이라 챌린지 인증 날짜도 오늘이다.
        self.experiments = {}
        for key, task in [("done1", "REST API 예외 응답 통일"), ("done2", "SQL 인덱스 효과 측정"),
                          ("running", "화면 컴포넌트 분리 리팩터링"), ("stopped", "배포 스크립트 자동화"),
                          ("planned", "테스트 코드 5개 추가")]:
            r = c.call("POST", "/api/experiments", {"jobRoleId": 1, "task": task, "budgetMinutes": 60,
                       "expectedOutput": "정리 문서 1개", "criterion": "결과를 한 줄로 설명할 수 있다"})
            eid = r["id"]
            self.experiments[key] = eid
            self.count("실험")
            if key in ("done1", "done2", "running", "stopped"):
                c.call("PATCH", f"/api/experiments/{eid}/status", {"status": "IN_PROGRESS"})
            if key in ("done1", "done2"):
                c.call("PUT", f"/api/experiments/{eid}/retrospective",
                       {"actual": "계획대로 진행하고 결과를 기록했다", "difficulty": "보통", "retryIntent": 4})
            if key == "stopped":
                c.call("PATCH", f"/api/experiments/{eid}/status", {"status": "STOPPED", "stopReason": "시간 부족"})
        print("  실험 5건(완료 2·진행 중 1·중단 1·계획 1)")

    # --- 다른 회원들
    def other_records(self):
        o = self.client("other")
        self.login("other")
        be = self.role_competencies(1)
        e1 = o.call("POST", "/api/experiences", {"doneDate": d(-5), "type": "PROJECT", "task": "다른 회원의 서버 구현 경험",
                    "competencies": [{"competencyId": be[0], "level": 2}]})["id"]
        e2 = o.call("POST", "/api/experiences", {"doneDate": d(-2), "type": "SELF", "task": "다른 회원의 SQL 공부",
                    "competencies": [{"competencyId": be[3], "level": 1}]})["id"]
        self.count("경험", 2)
        o.call("POST", "/api/checkins", {"experienceId": e1, "jobRoleId": 1, "reason": "VOLUNTEER", "doneDate": d(-4)})
        o.call("POST", "/api/checkins", {"experienceId": e2, "jobRoleId": 1, "reason": "ASSIGNED", "doneDate": d(-1)})
        self.count("체크아웃", 2)
        o.call("PUT", "/api/users/me/interest-roles", {"jobRoleIds": [1, 2]})
        self.count("관심 직무 설정 회원")
        print("  다른 회원: 경험 2·체크아웃 2·관심 직무 2개")
        self.login("empty")      # 기록 없는 회원: 로그인 확인만
        self.login("target")     # 멘토 부여 대상 일반 회원: 로그인 확인만
        print("  기록 없는 회원·멘토 부여 대상 회원: 기록 없음(의도)")

    # --- 챌린지
    def challenges(self):
        self.login("admin")
        adm = self.client("admin")
        main = self.client("main")
        chal = {}

        def create(key, title, role, start, end, goal, desc):
            r = adm.call("POST", "/api/challenges", multipart={"title": title, "description": desc, "jobRoleId": role,
                         "startDate": start, "endDate": end, "targetCount": goal}, ok=(201,))
            chal[key] = r["id"]
            self.count("챌린지")
            return r["id"]

        t = lambda s: f"[{self.p}] {s}"
        a = create("A", t("진행 중 목표 6·인증 8"), 1, d(-13), d(17), 6, "목표를 넘긴 챌린지(8 / 6)")
        b = create("B", t("진행 중 목표 6·인증 6"), 1, d(-13), d(17), 6, "목표를 정확히 채운 챌린지(6 / 6)")
        c = create("C", t("진행 중 목표 6·인증 3"), 1, d(-12), d(10), 6, "목표 전 챌린지(3 / 6)")
        dd = create("D", t("시작 전 목표 6"), 2, d(8), d(37), 6, "참여만 가능, 인증은 막힘")
        e = create("E", t("끝난 목표 3"), 1, d(-13), d(5), 3, "끝난 챌린지(종료일을 SQL 로 과거로 옮김)")
        f = create("F", t("진행 중 미참여"), 2, d(-3), d(26), 10, "참여 전 상태 확인용(아무도 참여하지 않음)")
        for k in ("A", "B", "C", "D", "E"):
            main.call("POST", f"/api/challenges/{chal[k]}/participation", ok=(201,))
            self.count("챌린지 참여")
        ck = self.checkins

        def cert(key, kind, aid):
            main.call("POST", f"/api/challenges/{chal[key]}/certifications", {"activityType": kind, "activityId": aid}, ok=(201,))
            self.count("챌린지 인증")

        for i in range(7):
            cert("A", "CHECKIN", ck[i])          # 체크아웃 7건
        cert("A", "EXPERIMENT", self.experiments["done1"])   # + 실험 1건 = 8 (목표 6 초과)
        for i in range(6):
            cert("B", "CHECKIN", ck[i])          # 6 / 6
        for i in range(3):
            cert("C", "CHECKIN", ck[i])          # 3 / 6
        for i in (7, 6, 2):
            cert("E", "CHECKIN", ck[i])          # 경과 11·9·3일. 종료일을 옮기면 3일 것은 기간 밖이 된다.
        title_e = t("끝난 목표 3")
        end_e = d(-5)
        print(f"  SQL: 챌린지 E(id {e}) 종료일 -> {end_e} — 이유: {SQL_REASONS[1].split(':')[0]}")
        rows = self.sql.run(f"UPDATE challenge SET end_date='{end_e}' WHERE id={int(e)} AND title='{title_e}';\nSELECT ROW_COUNT();")
        if not self.dry and (not rows or rows[-1][0] != "1"):
            raise Fail("끝난 챌린지의 종료일을 옮기지 못했어요(행 수 1이 아님). 백엔드가 쓰는 DB 와 --db 가 같은지 확인하세요.")
        self.chal = chal
        print("  챌린지 6건: A 8/6·B 6/6·C 3/6 진행 중, D 시작 전(참여), E 끝남(참여), F 미참여")

    # --- 팔로우·공고
    def social_and_postings(self):
        m, o, tg = self.client("main"), self.client("other"), self.client("target")
        uid = self.ids
        m.call("POST", f"/api/users/{uid['other']}/follow", ok=(201,))
        o.call("POST", f"/api/users/{uid['main']}/follow", ok=(201,))
        tg.call("POST", f"/api/users/{uid['main']}/follow", ok=(201,))
        self.count("팔로우", 3)
        print("  팔로우 3건(main→other, other→main, target→main)")
        for pid in TUNE_POSTINGS["scrap"]:
            m.call("POST", "/api/scraps", {"postingId": pid, "reason": "관심 있는 직무", "note": "테스트용 저장"}, ok=(201,))
            self.count("관심 공고(스크랩)")
        for pid, status in TUNE_POSTINGS["applications"].items():
            body = {"status": status, "memo": "테스트용 지원 상태"}
            if status != "PLANNED":
                body["appliedAt"] = d(-3)
            m.call("PUT", f"/api/postings/{pid}/application", body, ok=(200, 201))
            self.count("지원 상태")
        pid = TUNE_POSTINGS["schedule"]
        m.call("POST", "/api/schedules", {"type": "DEADLINE", "title": "테스트 공고 마감", "scheduleDate": d(3),
               "scheduleTime": "18:00", "postingId": pid}, ok=(201,))
        m.call("POST", "/api/schedules", {"type": "INTERVIEW", "title": "테스트 면접", "scheduleDate": d(5),
               "scheduleTime": "10:30", "memo": "연습용 일정"}, ok=(201,))
        m.call("POST", "/api/schedules", {"type": "ETC", "title": "시간 미정 일정", "scheduleDate": d(7)}, ok=(201,))
        self.count("일정", 3)
        print("  주계정: 관심 공고 3·지원 상태 3(지원 예정·지원함·면접)·일정 3(공고 연결 1)")

    # --- 알림 기준선
    def notifications_baseline(self):
        """위 단계가 만든 팔로우 알림을 모두 읽음 처리해 미읽음 0 으로 맞춘다(알림은 커밋 뒤 비동기로 쌓일 수 있어 몇 번 확인한다)."""
        import time
        for role in ("main", "other", "target", "empty", "admin"):
            c = self.client(role)
            for _ in range(6):
                c.call("PATCH", "/api/notifications/read-all")
                time.sleep(0.5 if not self.dry else 0)
                n = c.call("GET", "/api/notifications/unread-count")["count"]
                if n == 0:
                    break
            if n != 0:
                self.problems.append(f"{self.login_id(role)} 미읽음 알림 {n}건이 남았어요")
        self.counts["미읽음 알림(전 계정)"] = 0 if not self.problems else "확인 필요"

    # --- 검증
    def verify(self):
        if self.dry:
            return
        m = self.client("main")
        want = {"경험": 7, "체크아웃": 9, "실험": 5}
        got = {
            "경험": m.call("GET", "/api/experiences?size=50")["totalElements"],
            "체크아웃": m.call("GET", "/api/checkins?size=50")["totalElements"],
            "실험": m.call("GET", "/api/experiments?size=50")["totalElements"],
        }
        for k in want:
            if got[k] != want[k]:
                self.problems.append(f"주계정 {k} {got[k]}건(기대 {want[k]})")
        cl = {x["id"]: x for x in m.call("GET", "/api/challenges")}
        for key, goal in (("A", 8), ("B", 6), ("C", 3)):
            x = cl.get(self.chal[key])
            if not x or not x["joined"] or x["achieved"] != goal:
                self.problems.append(f"챌린지 {key} 달성 {x and x['achieved']}(기대 {goal})")
        if m.call("GET", "/api/notifications/unread-count")["count"] != 0:
            self.problems.append("주계정 미읽음 알림이 0이 아니에요")
        print("  검증: 주계정 경험 {경험}·체크아웃 {체크아웃}·실험 {실험}, 챌린지 달성 A {a}·B {b}·C {c}".format(
            a=cl[self.chal['A']]['achieved'], b=cl[self.chal['B']]['achieved'], c=cl[self.chal['C']]['achieved'], **got))


def preflight(a, sql, s):
    """아무것도 만들기 전에 확인한다: 서버·DB·TUNE 공고·같은 접두사 계정 없음."""
    anon = Client(a.base_url, "pre", False)
    try:
        anon.call("GET", "/api/health")
    except Fail as e:
        raise Fail(str(e))
    except ApiError as e:
        raise Fail(f"백엔드 상태 확인 실패: {e}")
    ids = sorted(set(TUNE_POSTINGS["scrap"]) | set(TUNE_POSTINGS["applications"]) | {TUNE_POSTINGS["schedule"]})
    rows = sql.run("SELECT id FROM job_posting WHERE eval_split='TUNE' AND id IN (%s);" % ",".join(map(str, ids)))
    found = sorted(int(r[0]) for r in rows)
    if found != ids:
        raise Fail(f"공고 {ids} 가 모두 조정용(TUNE)이 아니에요(확인된 것 {found}). --db 가 백엔드가 쓰는 DB 인지 확인하세요.")
    n = sql.scalar(f"SELECT COUNT(*) FROM users WHERE login_id LIKE '{a.prefix}\\_%';")
    if n != "0":
        raise Fail(f"DB 에 접두사 {a.prefix}_ 회원이 이미 {n}명 있어 아무것도 만들지 않았어요."
                   "\n  다른 --prefix 를 쓰거나 DB 를 새로 만든 뒤 다시 실행하세요.")


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
        sys.stderr.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description="WT-01 최종 테스트 데이터 준비(자세한 설명은 파일 맨 위)")
    ap.add_argument("--base-url", default="http://localhost:8080")
    ap.add_argument("--prefix", default="wt15", help="계정 아이디 접두사(소문자·숫자·밑줄 1~20자)")
    ap.add_argument("--mail-outbox", default=os.environ.get("MAIL_OUTBOX_DIR"),
                    help="백엔드의 MAIL_OUTBOX_DIR 폴더(가입 인증 번호를 읽는다)")
    ap.add_argument("--db", help="백엔드가 쓰는 DB 이름(SQL 단계용). 없으면 .env 의 DB_URL 에서 읽는다")
    ap.add_argument("--container", default="jobslab-mysql")
    ap.add_argument("--docker", help="docker 실행 파일 경로(기본: PATH, 없으면 Windows Docker Desktop 위치)")
    ap.add_argument("--dry-run", action="store_true", help="할 일만 출력하고 서버·DB 에는 아무것도 하지 않는다")
    a = ap.parse_args()

    if not re.fullmatch(r"[a-z0-9_]{1,20}", a.prefix):
        print("--prefix 는 소문자·숫자·밑줄 1~20자여야 해요.", file=sys.stderr)
        return 2
    db = a.db or db_name_from_env() or "jobslab"
    if not re.fullmatch(r"[A-Za-z0-9_]{1,64}", db):
        print("--db 이름이 올바르지 않아요.", file=sys.stderr)
        return 2
    pw = os.environ.get("WT_TEST_PASSWORD", "")
    if not a.dry_run:
        if not a.mail_outbox:
            print("--mail-outbox(또는 환경 변수 MAIL_OUTBOX_DIR)가 필요해요. 가입 인증 번호를 읽을 폴더예요.", file=sys.stderr)
            return 2
        if not pw:
            print("환경 변수 WT_TEST_PASSWORD 가 없어요. 테스트 회원 비밀번호(8~20자, 영어 대문자·소문자·숫자·특수문자 포함)를 넣고 다시 실행하세요.\n"
                  "  예: export WT_TEST_PASSWORD='...'   (값은 이 스크립트가 출력하지 않아요)", file=sys.stderr)
            return 2
        # 이 비밀번호는 새로 가입시키는 계정에만 쓴다(같은 접두사 계정이 있으면 사전 점검에서 멈춘다). 그래서 가입 규칙(12/21 QA 3차)을 그대로 건다.
        problem = signup_password_problem(pw)
        if problem:
            print(f"WT_TEST_PASSWORD 가 가입 비밀번호 규칙에 맞지 않아요: {problem}. (값은 출력하지 않아요)", file=sys.stderr)
            return 2

    sql = Sql(a.dry_run, a.container, db, find_docker(a.docker))
    s = Setup(a, pw, sql)
    print(f"WT-01 테스트 데이터 준비{' (dry-run: 아무것도 만들지 않음)' if a.dry_run else ''}")
    print(f"  서버 {a.base_url} · 접두사 {a.prefix} · DB {db}(컨테이너 {a.container}) · 오늘(KST) {today_kst()}")
    print("  SQL 로 하는 일과 이유:")
    for r in SQL_REASONS:
        print(f"    · {r}")
    steps = [
        ("사전 점검(서버·TUNE 공고·같은 접두사 계정 없음)", None),
        ("1. 회원 5명 가입(main·other·empty·target·admin)", s.register_all),
        ("2. 운영자 역할 부여(SQL)", s.promote_admin),
        ("3. 주계정 경험 7·체크아웃 9·분석 1·실험 5", s.main_records),
        ("4. 다른 회원 경험·체크아웃·관심 직무, 기록 없는 회원·멘토 부여 대상 확인", s.other_records),
        ("5. 챌린지 6건 등록·참여·인증(끝난 챌린지는 종료일 SQL)", s.challenges),
        ("6. 팔로우·관심 공고·지원 상태·일정", s.social_and_postings),
        ("7. 알림 읽음 처리(미읽음 0)", s.notifications_baseline),
        ("8. 검증", s.verify),
    ]
    try:
        for title, fn in steps:
            print(f"\n[{title}]")
            if fn is None:
                if a.dry_run:
                    print("  (dry-run: 건너뜀)")
                else:
                    preflight(a, sql, s)
                    print("  통과")
                continue
            fn()
    except Fail as e:
        print(f"\n중단: {e}", file=sys.stderr)
        return 2 if "사전 점검" in title else 1
    except ApiError as e:
        print(f"\n실행 중 오류({title}): {e}", file=sys.stderr)
        print("  일부만 만들어졌을 수 있어요. 다른 --prefix 로 다시 하거나 DB 를 새로 만드세요.", file=sys.stderr)
        return 1

    print("\n요약")
    for k, v in s.counts.items():
        print(f"  {k}: {v}")
    if not a.dry_run:
        print("  계정 id: " + ", ".join(f"{s.login_id(r)}={i}" for r, i in s.ids.items()))
        print("  챌린지 id: " + ", ".join(f"{k}={v}" for k, v in s.chal.items()))
    for p in s.problems:
        print(f"  주의: {p}")
    return 1 if s.problems else 0


if __name__ == "__main__":
    sys.exit(main())
