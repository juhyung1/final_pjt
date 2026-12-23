"""서버 코드에서 규칙을 그대로 읽는다. 스크립트에 복사본을 두지 않는다."""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PASSWORD_RULE = ROOT / "backend/src/main/java/com/ssafy/jobslab/domain/auth/PasswordRule.java"


def _constant(source, name):
    """public static final 상수 하나. 글자 상수는 자바의 역슬래시 표기를 푼다."""
    number = re.search(rf"\bint {name}\s*=\s*(\d+);", source)
    if number:
        return int(number.group(1))
    return re.search(rf'\bString {name}\s*=\s*"([^"]*)";', source).group(1).replace("\\\\", "\\")


def signup_password_problem(pw):
    """가입(POST /api/users) 비밀번호 규칙에 어긋나면 서버와 같은 안내 문구, 맞으면 빈 문자열."""
    source = PASSWORD_RULE.read_text(encoding="utf-8")
    ok = (_constant(source, "MIN") <= len(pw) <= _constant(source, "MAX")
          and re.fullmatch(_constant(source, "PATTERN"), pw))
    return "" if ok else _constant(source, "MESSAGE")
