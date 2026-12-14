#!/usr/bin/env python
"""시연용 챌린지 준비 스크립트 (QA 결정 D-15).

점검용 챌린지("[QA 테스트]"로 시작하는 제목)를 지우고 시연용 챌린지를 연다. 운영자 API만 쓴다(DB에 직접 쓰지 않는다).
챌린지는 만든 운영자(created_by)가 꼭 있어야 해서 마이그레이션으로 넣을 수 없다. 그래서 운영자 로그인으로 API를 부른다.

실행(저장소 루트에서):
  export DEMO_ADMIN_PASSWORD='<운영자 비밀번호>'        # 없으면 터미널에서 묻는다(화면에 보이지 않음)
  python -I data/scripts/demo_challenges.py --base-url https://<서버 주소> --login-id <운영자 아이디>          # 미리 보기
  python -I data/scripts/demo_challenges.py --base-url https://<서버 주소> --login-id <운영자 아이디> --apply  # 실제 반영

미리 보기(기본):
  로그인해서 지금 챌린지 목록을 읽고, 지울 챌린지와 새로 열 챌린지를 출력만 한다. 아무것도 바꾸지 않는다.
--apply:
  1) 제목이 "[QA 테스트]"로 시작하는 챌린지를 지운다(소프트 삭제, 목록·상세에서 빠진다). --keep-qa 를 주면 지우지 않는다.
  2) 아래 DEMO_CHALLENGES 가운데 같은 제목이 아직 없는 것만 연다. 두 번 실행해도 중복되지 않는다.

안전 규칙:
  - 비밀번호는 환경 변수 DEMO_ADMIN_PASSWORD 나 터미널 입력에서만 읽고 출력하지 않는다. .env 는 읽지 않는다.
  - 로그인은 한 번만 시도한다(로그인 실패가 쌓이면 계정이 잠길 수 있다).
  - 운영자 계정이 아니면 아무것도 하지 않고 멈춘다.
  - 지우는 대상은 제목이 "[QA 테스트]"로 시작하는 챌린지뿐이다. id 로 지우지 않는다.

날짜(기본): 시작 2026-12-15(최종 테스트 시작), 종료 2026-12-31(발표 12/24 뒤).
  D-15 결정의 "시작일은 시연 전날 이전, 종료일은 시연일 이후"를 따른다. 리허설(12/15~17) 동안 쓴 체크인도 인증할 수 있다.
  --start·--end 로 바꿀 수 있다.

종료 코드: 성공 0, 사전 점검 실패(비밀번호 없음·로그인 실패·운영자 아님·서버 연결 불가) 2, 실행 중 오류 1.
"""
import argparse
import getpass
import http.cookiejar
import json
import os
import re
import sys
import urllib.error
import urllib.request
import uuid
from datetime import date

QA_PREFIX = "[QA 테스트]"
DEFAULT_START = "2026-12-15"
DEFAULT_END = "2026-12-31"

# 시연용 챌린지. 내용은 12/14에 확정했다(D-15, 유예린 님 답): 시연 흐름이 데이터 엔지니어링·QA라서 프론트엔드 항목을 QA 항목으로 바꿨다.
# 직무 id: 1 백엔드, 2 프론트엔드, 3 데이터 엔지니어링, 4 QA (data/seed/dictionary_v1). 이미지는 넣지 않는다(선택 칸).
DEMO_CHALLENGES = [
    {
        "title": "12월 백엔드 실습 5번 기록하기",
        "jobRoleId": 1,
        "targetCount": 5,
        "description": "API·DB를 다룬 실습이나 과제를 하고 1분 체크인으로 남겨 보세요. "
        "체크인이나 실험으로 5번 인증하면 달성이에요.",
    },
    {
        "title": "QA 테스트 케이스 3개 직접 써 보기",
        "jobRoleId": 4,
        "targetCount": 3,
        "description": "작은 기능 하나를 골라 테스트 케이스를 써 보고 1분 체크인이나 실험으로 남겨 보세요. "
        "3번 인증하면 달성이에요.",
    },
]


class Fail(Exception):
    """사전 점검 실패(종료 코드 2)."""


class ApiError(Exception):
    def __init__(self, status, code, message):
        super().__init__(f"{status} {code}: {message}")
        self.status, self.code = status, code


class Client:
    """세션 쿠키 + XSRF 헤더를 처리하는 작은 HTTP 클라이언트."""

    def __init__(self, base):
        self.base = base.rstrip("/")
        self.jar = http.cookiejar.CookieJar()
        self.opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.jar))

    def _xsrf(self):
        for c in self.jar:
            if c.name == "XSRF-TOKEN" and c.value:
                return c.value
        return None

    def call(self, method, path, body=None, multipart=None, ok=(200, 201, 204)):
        hdr = {"Accept": "application/json"}
        data = None
        if multipart is not None:
            boundary = "demo" + uuid.uuid4().hex
            parts = [
                f'--{boundary}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'
                for k, v in multipart.items()
            ]
            data = ("".join(parts) + f"--{boundary}--\r\n").encode("utf-8")
            hdr["Content-Type"] = f"multipart/form-data; boundary={boundary}"
        elif body is not None:
            data = json.dumps(body, ensure_ascii=False).encode("utf-8")
            hdr["Content-Type"] = "application/json"
        if method != "GET":
            if self._xsrf() is None:
                self.call("GET", "/api/auth/csrf")
            hdr["X-XSRF-TOKEN"] = self._xsrf() or ""
        req = urllib.request.Request(self.base + path, data=data, method=method, headers=hdr)
        try:
            with self.opener.open(req, timeout=30) as res:
                status, raw = res.status, res.read()
        except urllib.error.HTTPError as e:
            status, raw = e.code, e.read()
        except urllib.error.URLError as e:
            raise Fail(f"서버에 연결하지 못했어요({self.base}): {e.reason}")
        try:
            payload = json.loads(raw.decode("utf-8")) if raw else None
        except ValueError:
            payload = None
        if status not in ok:
            code = payload.get("code", "") if isinstance(payload, dict) else ""
            msg = payload.get("message", "") if isinstance(payload, dict) else ""
            raise ApiError(status, code, msg)
        return payload


def read_password():
    pw = os.environ.get("DEMO_ADMIN_PASSWORD")
    if pw:
        return pw
    # 입력과 출력이 모두 터미널일 때만 묻는다. Windows 에서는 입력을 NUL 로 돌려도 isatty() 가 참이라
    # 입력만 보면 파이프·자동 실행에서 getpass 가 입력을 기다리며 멈춘다.
    if sys.stdin.isatty() and sys.stdout.isatty():
        return getpass.getpass("운영자 비밀번호(화면에 보이지 않아요): ")
    raise Fail("비밀번호가 없어요. 환경 변수 DEMO_ADMIN_PASSWORD 를 주거나 터미널에서 실행해 주세요.")


def plan(existing, demo, keep_qa):
    """지울 챌린지와 새로 열 챌린지를 고른다. existing 은 GET /api/challenges 응답(지워진 챌린지는 없다)."""
    to_delete = [] if keep_qa else [c for c in existing if str(c.get("title", "")).startswith(QA_PREFIX)]
    titles = {str(c.get("title", "")).strip() for c in existing}
    to_create = [c for c in demo if c["title"].strip() not in titles]
    skipped = [c for c in demo if c["title"].strip() in titles]
    return to_delete, to_create, skipped


ISO_DATE = re.compile(r"\d{4}-\d{2}-\d{2}")


def check_period(start, end):
    """서버(@DateTimeFormat ISO.DATE)와 같은 YYYY-MM-DD 만 받는다.

    Python 3.11 의 fromisoformat 은 20261215 같은 형식도 받아서, 형식을 먼저 본다.
    --apply 는 지우기를 먼저 하므로, 서버가 거절할 날짜는 지우기 전에 멈춰야 한다.
    """
    if not (ISO_DATE.fullmatch(start or "") and ISO_DATE.fullmatch(end or "")):
        raise Fail("--start·--end 는 YYYY-MM-DD 로 주세요.")
    try:
        s, e = date.fromisoformat(start), date.fromisoformat(end)
    except ValueError:
        raise Fail("--start·--end 는 YYYY-MM-DD 로 주세요.")
    if e < s:
        raise Fail("종료일은 시작일과 같거나 뒤여야 해요.")
    return s.isoformat(), e.isoformat()


def main(argv=None):
    ap = argparse.ArgumentParser(description="시연용 챌린지 준비 (D-15). 기본은 미리 보기.")
    ap.add_argument("--base-url", required=True, help="서버 주소, 예: http://localhost:8080")
    ap.add_argument("--login-id", required=True, help="운영자 아이디")
    ap.add_argument("--apply", action="store_true", help="실제로 지우고 연다(없으면 미리 보기)")
    ap.add_argument("--keep-qa", action="store_true", help='"[QA 테스트]" 챌린지를 지우지 않는다')
    ap.add_argument("--start", default=DEFAULT_START, help=f"시작일(기본 {DEFAULT_START})")
    ap.add_argument("--end", default=DEFAULT_END, help=f"종료일(기본 {DEFAULT_END})")
    a = ap.parse_args(argv)

    try:
        a.start, a.end = check_period(a.start, a.end)
        password = read_password()
        client = Client(a.base_url)
        try:
            me = client.call("POST", "/api/auth/login", {"loginId": a.login_id, "password": password})
        except ApiError as e:
            raise Fail(f"로그인하지 못했어요({e.status} {e.code}). 다시 시도하기 전에 아이디·비밀번호를 확인해 주세요.")
        if not isinstance(me, dict) or me.get("role") != "ADMIN":
            raise Fail("운영자 계정이 아니에요. 운영자 역할이 있는 계정으로 실행해 주세요.")
        existing = client.call("GET", "/api/challenges") or []
    except Fail as e:
        print(f"[멈춤] {e}", file=sys.stderr)
        return 2
    except ApiError as e:
        print(f"[오류] {e}", file=sys.stderr)
        return 1

    to_delete, to_create, skipped = plan(existing, DEMO_CHALLENGES, a.keep_qa)
    mode = "반영" if a.apply else "미리 보기(아무것도 바꾸지 않음)"
    print(f"== 시연용 챌린지 준비: {mode}")
    print(f"지금 챌린지 {len(existing)}개")
    print(f"지울 챌린지 {len(to_delete)}개" + (" (--keep-qa)" if a.keep_qa else ""))
    for c in to_delete:
        print(f"  - id {c.get('id')} {c.get('title')} ({c.get('startDate')}~{c.get('endDate')})")
    print(f"새로 열 챌린지 {len(to_create)}개 ({a.start}~{a.end})")
    for c in to_create:
        print(f"  + {c['title']} (직무 {c['jobRoleId']}, 목표 {c['targetCount']}회)")
    for c in skipped:
        print(f"  = 이미 있음: {c['title']}")
    if not a.apply:
        print("미리 보기만 했어요. 반영하려면 --apply 를 붙여 다시 실행해 주세요.")
        return 0

    try:
        for c in to_delete:
            client.call("DELETE", f"/api/challenges/{c['id']}", ok=(204,))
            print(f"  지움: id {c['id']}")
        for c in to_create:
            r = client.call(
                "POST",
                "/api/challenges",
                multipart={
                    "title": c["title"],
                    "description": c["description"],
                    "jobRoleId": c["jobRoleId"],
                    "startDate": a.start,
                    "endDate": a.end,
                    "targetCount": c["targetCount"],
                },
                ok=(201,),
            )
            print(f"  열었음: id {r.get('id') if isinstance(r, dict) else '?'} {c['title']}")
    except ApiError as e:
        print(f"[오류] {e}. 여기까지 반영됐어요. 다시 실행하면 남은 것만 해요.", file=sys.stderr)
        return 1
    print("끝났어요.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
