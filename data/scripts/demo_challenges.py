"""시연용 챌린지 준비 스크립트 (QA 결정 D-15).

점검용 챌린지("[QA 테스트]"로 시작하는 제목)를 지우고 시연용 챌린지를 연다. 운영자 API만 쓴다(DB에 직접 쓰지 않는다).
챌린지는 만든 운영자(created_by)가 꼭 있어야 해서 마이그레이션으로 넣을 수 없다. 그래서 운영자 로그인으로 API를 부른다.

챌린지 내용과 기간은 data/seed/demo_challenges/challenges.json 에, 이미지는 같은 폴더에 둔다.

실행(저장소 루트에서):
  export DEMO_ADMIN_PASSWORD='<운영자 비밀번호>'        # 없으면 터미널에서 묻는다(화면에 보이지 않음)
  python -I data/scripts/demo_challenges.py --base-url https://<서버 주소> --login-id <운영자 아이디>          # 미리 보기
  python -I data/scripts/demo_challenges.py --base-url https://<서버 주소> --login-id <운영자 아이디> --apply  # 실제 반영

미리 보기(기본):
  로그인해서 지금 챌린지 목록을 읽고, 지울 챌린지·새로 열 챌린지·이미지를 넣을 챌린지를 출력만 한다. 아무것도 바꾸지 않는다.
--apply:
  1) 제목이 "[QA 테스트]"로 시작하는 챌린지를 지운다(소프트 삭제, 목록·상세에서 빠진다). --keep-qa 를 주면 지우지 않는다.
  2) challenges.json 가운데 같은 제목이 아직 없는 것만 이미지와 함께 연다. 두 번 실행해도 중복되지 않는다.
  3) 같은 제목이 이미 있는데 이미지가 없으면 이미지만 넣는다(PUT /api/challenges/{id}/image, 참여·인증은 그대로).
     이미지가 이미 있으면 그대로 둔다. 서버에 이 API 가 배포되어 있어야 한다.

안전 규칙:
  - 비밀번호는 환경 변수 DEMO_ADMIN_PASSWORD 나 터미널 입력에서만 읽고 출력하지 않는다. .env 는 읽지 않는다.
  - 로그인은 한 번만 시도한다(로그인 실패가 쌓이면 계정이 잠길 수 있다).
  - 운영자 계정이 아니면 아무것도 하지 않고 멈춘다.
  - 지우는 대상은 제목이 "[QA 테스트]"로 시작하는 챌린지뿐이다. id 로 지우지 않는다.
  - challenges.json 의 칸·날짜나 이미지 파일이 잘못되면 서버에 요청을 보내기 전에 멈춘다.

종료 코드: 성공 0, 사전 점검 실패(JSON·이미지 오류·비밀번호 없음·로그인 실패·운영자 아님·서버 연결 불가) 2, 실행 중 오류 1.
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
from pathlib import Path

QA_PREFIX = "[QA 테스트]"
SEED_DIR = Path(__file__).resolve().parents[1] / "seed" / "demo_challenges"
# challenges.json 의 칸. imageScene 은 그림을 만드는 generate_challenge_images.py 가 쓴다.
FIELDS = ("slug", "title", "jobRoleId", "startDate", "endDate", "targetCount", "description", "image", "imageScene")
# 직무 id: 1 백엔드, 2 프론트엔드, 3 데이터 엔지니어링, 4 QA (data/seed/dictionary_v1).
JOB_ROLE_IDS = (1, 2, 3, 4)
# 서버(ChallengeService·ChallengeImageStore)와 같은 한도.
MAX_TITLE = 255
MAX_DESCRIPTION = 2000
MAX_TARGET = 365
MAX_IMAGE_BYTES = 5 * 1024 * 1024


class Fail(Exception):
    """사전 점검 실패(종료 코드 2)."""


class ApiError(Exception):
    def __init__(self, status, code, message):
        super().__init__(f"{status} {code}: {message}")
        self.status, self.code = status, code


def multipart_body(boundary, fields, files):
    parts = [
        f'--{boundary}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode("utf-8")
        for k, v in fields.items()
    ]
    for name, (filename, content) in files.items():
        head = (
            f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"; filename="{filename}"\r\n'
            "Content-Type: image/webp\r\n\r\n"
        )
        parts.append(head.encode("utf-8") + content + b"\r\n")
    return b"".join(parts) + f"--{boundary}--\r\n".encode("utf-8")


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

    def call(self, method, path, body=None, multipart=None, files=None, ok=(200, 201, 204)):
        """multipart 는 글자 칸, files 는 파일 칸 {칸 이름: (파일 이름, 바이트)}. 파일은 image/webp 로 보낸다."""
        hdr = {"Accept": "application/json"}
        data = None
        if multipart is not None or files is not None:
            boundary = "demo" + uuid.uuid4().hex
            data = multipart_body(boundary, multipart or {}, files or {})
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
    """할 일을 고른다. existing 은 GET /api/challenges 응답(지워진 챌린지는 없다).

    돌려주는 값: (지울 챌린지, 새로 열 챌린지, 이미지를 넣을 (지금 챌린지, 시연 챌린지), 그대로 둘 챌린지)
    """
    to_delete = [] if keep_qa else [c for c in existing if str(c.get("title", "")).startswith(QA_PREFIX)]
    by_title = {}
    for c in existing:
        by_title.setdefault(str(c.get("title", "")).strip(), []).append(c)
    to_create, to_image, skipped = [], [], []
    for d in demo:
        found = by_title.get(d["title"].strip(), [])
        if not found:
            to_create.append(d)
            continue
        no_image = [c for c in found if not c.get("imageUrl")]
        to_image.extend((c, d) for c in no_image)
        if not no_image:
            skipped.append(d)
    return to_delete, to_create, to_image, skipped


ISO_DATE = re.compile(r"\d{4}-\d{2}-\d{2}")
IMAGE_NAME = re.compile(r"[A-Za-z0-9._-]+\.webp")


def check_period(start, end):
    """서버(@DateTimeFormat ISO.DATE)와 같은 YYYY-MM-DD 만 받는다.

    Python 3.11 의 fromisoformat 은 20261215 같은 형식도 받아서, 형식을 먼저 본다.
    """
    wrong = "startDate·endDate 는 YYYY-MM-DD 로 주세요."
    if not all(isinstance(v, str) and ISO_DATE.fullmatch(v) for v in (start, end)):
        raise Fail(wrong)
    try:
        s, e = date.fromisoformat(start), date.fromisoformat(end)
    except ValueError:
        raise Fail(wrong)
    if e < s:
        raise Fail("종료일은 시작일과 같거나 뒤여야 해요.")


def is_int_between(value, low, high):
    # bool 은 int 의 하위 형이라 따로 거른다.
    return type(value) is int and low <= value <= high


def check_challenge(c):
    """챌린지 한 개의 칸을 확인한다(이미지 파일은 read_image 가 본다)."""
    if not isinstance(c, dict) or set(c) != set(FIELDS):
        raise Fail(f"칸은 {', '.join(FIELDS)} 이어야 해요.")
    for key in ("slug", "title", "description", "image", "imageScene"):
        if not isinstance(c[key], str) or not c[key].strip():
            raise Fail(f"{key} 는 비어 있지 않은 글자여야 해요.")
    if len(c["title"].strip()) > MAX_TITLE:
        raise Fail(f"title 은 {MAX_TITLE}자까지예요.")
    if c["title"].strip().startswith(QA_PREFIX):
        raise Fail(f'title 은 "{QA_PREFIX}"로 시작할 수 없어요(다음 실행 때 지워져요).')
    if len(c["description"]) > MAX_DESCRIPTION:
        raise Fail(f"description 은 {MAX_DESCRIPTION}자까지예요.")
    if type(c["jobRoleId"]) is not int or c["jobRoleId"] not in JOB_ROLE_IDS:
        raise Fail(f"jobRoleId 는 {JOB_ROLE_IDS} 중 하나여야 해요.")
    if not is_int_between(c["targetCount"], 1, MAX_TARGET):
        raise Fail(f"targetCount 는 1~{MAX_TARGET} 사이 정수여야 해요.")
    check_period(c["startDate"], c["endDate"])


def read_image(seed_dir, name):
    """seed 폴더 안의 webp 파일을 읽는다. 서버가 거절할 파일은 여기서 멈춘다."""
    if not IMAGE_NAME.fullmatch(name):
        raise Fail(f"image 는 폴더 없이 .webp 파일 이름만 주세요: {name}")
    try:
        content = (seed_dir / name).read_bytes()
    except OSError:
        raise Fail(f"이미지 파일을 읽지 못했어요: {seed_dir / name}")
    if len(content) > MAX_IMAGE_BYTES:
        raise Fail(f"이미지는 5MB 이하여야 해요: {name}")
    if content[:4] != b"RIFF" or content[8:12] != b"WEBP":
        raise Fail(f"webp 파일이 아니에요: {name}")
    return content


def load_challenges(seed_dir):
    """challenges.json 과 이미지를 모두 읽고 확인한다. 하나라도 잘못되면 Fail. 이미지 바이트는 imageBytes 에 담는다."""
    path = seed_dir / "challenges.json"
    try:
        items = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as e:
        raise Fail(f"{path} 를 읽지 못했어요: {e}")
    if not isinstance(items, list) or not items:
        raise Fail(f"{path} 는 챌린지가 하나 이상 든 배열이어야 해요.")
    seen_slugs, seen_titles, loaded = set(), set(), []
    for number, c in enumerate(items, 1):
        try:
            check_challenge(c)
            if c["slug"] in seen_slugs or c["title"].strip() in seen_titles:
                raise Fail("slug 나 title 이 앞의 챌린지와 겹쳐요.")
            seen_slugs.add(c["slug"])
            seen_titles.add(c["title"].strip())
            loaded.append({**c, "imageBytes": read_image(seed_dir, c["image"])})
        except Fail as e:
            raise Fail(f"challenges.json {number}번째: {e}")
    return loaded


def image_part(c):
    return {"image": (c["image"], c["imageBytes"])}


def main(argv=None):
    ap = argparse.ArgumentParser(description="시연용 챌린지 준비 (D-15). 기본은 미리 보기.")
    ap.add_argument("--base-url", required=True, help="서버 주소, 예: http://localhost:8080")
    ap.add_argument("--login-id", required=True, help="운영자 아이디")
    ap.add_argument("--apply", action="store_true", help="실제로 지우고 열고 이미지를 넣는다(없으면 미리 보기)")
    ap.add_argument("--keep-qa", action="store_true", help='"[QA 테스트]" 챌린지를 지우지 않는다')
    a = ap.parse_args(argv)

    try:
        demo = load_challenges(SEED_DIR)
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

    to_delete, to_create, to_image, skipped = plan(existing, demo, a.keep_qa)
    mode = "반영" if a.apply else "미리 보기(아무것도 바꾸지 않음)"
    print(f"== 시연용 챌린지 준비: {mode}")
    print(f"지금 챌린지 {len(existing)}개")
    print(f"지울 챌린지 {len(to_delete)}개" + (" (--keep-qa)" if a.keep_qa else ""))
    for c in to_delete:
        print(f"  - id {c.get('id')} {c.get('title')} ({c.get('startDate')}~{c.get('endDate')})")
    print(f"새로 열 챌린지 {len(to_create)}개")
    for c in to_create:
        print(f"  + {c['title']} (직무 {c['jobRoleId']}, 목표 {c['targetCount']}회, {c['startDate']}~{c['endDate']})")
    print(f"이미지 넣을 챌린지 {len(to_image)}개")
    for c, d in to_image:
        print(f"  * id {c.get('id')} {c.get('title')} ({d['image']})")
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
                    "startDate": c["startDate"],
                    "endDate": c["endDate"],
                    "targetCount": c["targetCount"],
                },
                files=image_part(c),
                ok=(201,),
            )
            print(f"  열었음: id {r.get('id') if isinstance(r, dict) else '?'} {c['title']}")
        for c, d in to_image:
            client.call("PUT", f"/api/challenges/{c['id']}/image", files=image_part(d), ok=(200,))
            print(f"  이미지 넣음: id {c['id']} {c.get('title')}")
    except (ApiError, Fail) as e:
        print(f"[오류] {e}. 여기까지 반영됐어요. 다시 실행하면 남은 것만 해요.", file=sys.stderr)
        return 1
    print("끝났어요.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
