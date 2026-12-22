"""스크립트로 회원을 가입시킬 때 쓰는 이메일 인증 도우미(12/22 이메일 가입).

가입에는 메일로 받은 인증 번호가 필요하다. 스크립트는 메일함을 읽지 않으므로, 로컬 백엔드를 MAIL_OUTBOX_DIR 로 띄워
(APP_BASE_URL 이 localhost 일 때만 켜진다) 그 폴더에 쓰인 메일 파일에서 번호를 읽는다. 운영 서버에는 쓸 수 없다.

call 은 스크립트의 HTTP 클라이언트 call(method, path, body, ok=...) 이다. 인증 결과는 세션에 남으므로
번호를 요청·확인한 클라이언트로 바로 가입해야 한다.
"""
import os
import re


def snapshot(directory):
    """지금까지 쌓인 메일 파일 이름. 요청 전에 찍어 두고 새로 생긴 파일만 읽는다."""
    try:
        return {n for n in os.listdir(directory) if n.endswith(".txt")}
    except FileNotFoundError:
        return set()


def read_code(directory, email, before):
    """before 뒤에 생긴 email 앞 메일의 6자리 인증 번호."""
    for name in sorted(snapshot(directory) - before, reverse=True):
        with open(os.path.join(directory, name), encoding="utf-8") as f:
            text = f.read()
        if not text.startswith(f"To: {email}\n"):
            continue
        found = re.search(r"^인증 번호: (\d{6})$", text, re.M)
        if found:
            return found.group(1)
    raise RuntimeError(f"{directory} 에 {email} 앞으로 온 메일이 없어요. 백엔드의 MAIL_OUTBOX_DIR 과 같은 폴더인지 확인해 주세요.")


def request_code(call, directory, email):
    """인증 번호를 요청해 읽는다. 이미 쓰는 주소면(409, 메일 없음) None."""
    before = snapshot(directory)
    answer = call("POST", "/api/auth/email/code", {"email": email}, ok=(200, 409))
    if isinstance(answer, dict) and answer.get("code") == "LOGIN_ID_DUPLICATE":
        return None
    return read_code(directory, email, before)


def confirm_code(call, email, code):
    call("POST", "/api/auth/email/verify", {"email": email, "code": code}, ok=(204,))
