#!/usr/bin/env python
"""시연용 커뮤니티 글 준비 스크립트 (12/21 QA 5번).

시연 회원 5명을 가입시키고, 그 회원들로 네 게시판(실험 후기·멘토 Q&A·자유·팀 모집)에 글 12개와 댓글·좋아요·스크랩을 남긴다.
공개 API만 쓴다(DB에 직접 쓰지 않는다). 글은 글쓴이 회원이 꼭 있어야 하고, 인기글(최근 7일 좋아요순)에는
다른 회원의 좋아요가 필요해서 마이그레이션 대신 회원 가입부터 API로 한다(사용자 결정, 12/21).

실행(저장소 루트에서):
  export DEMO_COMMUNITY_PASSWORD='<시연 회원 비밀번호, 8~20자·대문자·소문자·숫자·특수문자 포함>'   # 없으면 터미널에서 묻는다(화면에 보이지 않음)
  python -I data/scripts/demo_community.py --base-url https://<서버 주소>            # 미리 보기(비밀번호 필요 없음)
  python -I data/scripts/demo_community.py --base-url http://localhost:8080 --apply --mail-outbox <폴더>  # 로컬: 가입까지
  python -I data/scripts/demo_community.py --base-url https://<서버 주소> --existing --ids <5개> --apply    # 이미 있는 계정으로
  python -I data/scripts/demo_community.py --base-url https://<서버 주소> --cleanup  # 시연 글 지우기 + 시연 회원 탈퇴

이메일 가입(12/22): 새 회원 아이디는 이메일이고 가입에 메일 인증 번호가 필요하다. 새로 가입시키는 --apply 는 백엔드를
MAIL_OUTBOX_DIR 로 띄운 로컬에서만 된다(--mail-outbox 에 같은 폴더를 준다). 운영 서버에서는 화면에서 가입한 뒤 --existing 을 쓴다.
12/22 전에 만든 시연 회원(demo_cm1 처럼 이메일이 아닌 아이디)을 지우거나 쓰려면 --ids 로 그 아이디를 직접 준다.

미리 보기(기본):
  만들 회원·글·좋아요 수와 예상 인기글 3개를 출력만 한다. 아무것도 바꾸지 않는다.
--apply:
  1) 시연 회원 아이디(<접두사>_cm1~5@example.com)가 하나라도 이미 있으면 아무것도 만들지 않고 멈춘다(두 번 실행해도 중복되지 않는다).
  2) 직무 id 1~4 의 이름이 예상(백엔드·프론트엔드·데이터 엔지니어링·QA)과 다르면 멈춘다.
  3) 회원 가입 → 글 → 댓글 → 좋아요 → 스크랩 순서로 만든다.
--cleanup:
  시연 회원마다 한 번 로그인해서, 아래 DEMO_POSTS 제목과 같고 그 회원이 쓴 글(상세의 mine)만 지운다(댓글·좋아요·스크랩도 같이 지워진다).
  그다음 시연 회원을 탈퇴시킨다(--keep-accounts 를 주면 남긴다). 로그인이 안 되는 회원(없거나 이미 탈퇴)은 건너뛴다.
  탈퇴한 아이디는 다시 쓸 수 없어서(닉네임은 풀린다) 정리 뒤 다시 만들려면 다른 --prefix 를 준다.
  정리는 로그인·탈퇴만 하므로 비밀번호에 가입 규칙(8~20자·대소문자·숫자·특수문자, 12/21 QA 3차)을 걸지 않는다. 규칙 전에 만든
  회원(예: 비밀번호가 아이디와 같은 test0001~test0005)도 지울 수 있게, 비어 있지 않고 UTF-8 72바이트 이하이기만 하면 된다.
  가입(미리 보기·--apply)은 새 규칙을 따른다.

추가 글 묶음(12/22): 글 60개·댓글 70개·좋아요 80개·스크랩 15개가 data/scripts/demo_community_more.json 에 따로 있다(.py 를 짧게 두려고 분리).
  --set more         이 묶음을 반영·정리한다(기본 original 은 위의 12개이고 동작이 그대로다).
                     추가 묶음은 원래 12개를 쓴 회원 위에 얹는 글이라, 반영(미리 보기 포함)은 --existing 과 같이 줘야 한다(없으면 종료 2).
  --existing         회원을 새로 가입시키지 않고 --ids 로 준 기존 계정으로 로그인해서 쓴다(예: 운영에 있는 test0001~test0005).
                     --apply 가 먼저 회원마다 한 번씩만 로그인해 보고(그 세션을 그대로 쓴다), 하나라도 안 되면 아무것도 만들지 않고 종료 코드 2 로 멈춘다.
                     "아이디가 이미 있으면 멈춘다"는 점검은 건너뛰고, 대신 그 묶음의 제목이 이 회원들의 글로 이미 있으면 멈춘다(두 번 실행해도 중복되지 않는다).
                     미리 보기는 로그인하지 않는다(로그인·제목 점검은 --apply 때 한다). 비밀번호는 로그인 규칙만 본다(가입 규칙 전에 만든 계정도 쓸 수 있다).
  --cleanup --set more --keep-accounts   회원이 쓴 글 중 제목이 추가 묶음에 있는 것만 지운다. 회원은 남긴다(--set more 정리는 --keep-accounts 가 꼭 필요하다:
                     회원을 탈퇴시키면 원래 12개 글의 글쓴이가 사라진다).
  --delay 초          쓰기 요청마다 쉬는 시간(기본 0.1). 서버에 쓰기 횟수 제한은 없지만 글 60개 묶음은 요청이 230번쯤이라 조금 천천히 보낸다.
  인기글 예상은 원래 12개와 추가 묶음을 합쳐서 계산한다(추가 글은 모두 좋아요 2개 이하라 원래 인기글 3개가 그대로다).

인기글 기간: 작성 시각은 실행한 때다. 인기글은 최근 7일 안에 쓴 글만 보이므로 시연일(12/24) 전 7일 안에 --apply 한다.

안전 규칙:
  - 비밀번호는 환경 변수 DEMO_COMMUNITY_PASSWORD 나 터미널 입력에서만 읽고 출력하지 않는다. .env 는 읽지 않는다.
  - 로그인은 회원마다 한 번만 시도한다(로그인 실패가 쌓이면 계정이 잠길 수 있다).
  - 지우는 대상은 시연 회원이 쓴 글 중 제목이 DEMO_POSTS 와 같은 글뿐이다. id 로 지우지 않는다.
  - 운영자 계정은 쓰지 않는다.

종료 코드: 성공 0, 사전 점검 실패(비밀번호 없음·메일 폴더 없음·아이디 이미 있음·직무 이름 다름·서버 연결 불가·--existing 로그인 실패·제목 이미 있음) 2, 실행 중 오류 1.
"""
import argparse
import getpass
import http.cookiejar
import json
import os
import sys
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request

# python -I 는 스크립트 폴더를 import 경로에 넣지 않는다.
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import signup_mail  # noqa: E402

MORE_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "demo_community_more.json")
PASSWORD_ENV = "DEMO_COMMUNITY_PASSWORD"
DEFAULT_PREFIX = "demo"
KEYWORD_MAX = 50  # 게시판 검색어 최대 길이(PostService.MAX_KEYWORD). 지우기에서 제목으로 찾을 때 쓴다.

# 직무 id → 기대 이름 (data/seed/dictionary_v1). 다르면 글의 직무가 엉뚱해지므로 --apply 전에 멈춘다.
JOB_ROLES = {1: "백엔드", 2: "프론트엔드", 3: "데이터 엔지니어링", 4: "QA"}

# 시연 회원. 아이디는 <접두사>_cm<번호>@example.com, 닉네임은 다른 회원과 겹치면 가입이 409 NICKNAME_DUPLICATE 로 멈춘다.
MEMBERS = [
    {"nickname": "서버한스푼", "name": "시연 회원 1"},
    {"nickname": "데이터길잡이", "name": "시연 회원 2"},
    {"nickname": "버그사냥꾼", "name": "시연 회원 3"},
    {"nickname": "픽셀정리", "name": "시연 회원 4"},
    {"nickname": "커리어고민중", "name": "시연 회원 5"},
]

# 시연 글. author·likes·scraps·comments 의 숫자는 MEMBERS 순서(0부터)다. 좋아요는 글쓴이가 아닌 회원만 누른다.
# 인기글(좋아요순, 같으면 조회수·최신순) 예상: 1번(4) → 3번(3, 2번보다 나중에 씀) → 2번(3). 나머지는 2개 이하.
DEMO_POSTS = [
    {
        "author": 0, "board": "REVIEW", "role": 1,
        "title": "CRUD API 하나를 끝까지 만들어 본 3주 실험 후기",
        "body": "주 3번, 한 번에 1시간씩 게시판 API 하나를 처음부터 끝까지 만들어 봤어요.\n\n"
        "1주차에는 테이블을 설계하고 목록·상세 API를 만들었고, 2주차에는 수정·삭제와 입력 검사를 붙였어요. "
        "3주차에는 MockMvc로 컨트롤러 테스트를 쓰고 배포까지 해 봤습니다.\n\n"
        "제일 오래 걸린 건 오류 응답 모양을 정하는 일이었어요. 화면에서 어떤 문구를 보여 줄지 생각하니 코드가 바뀌더라고요. "
        "백엔드가 맞는지 확인하려고 시작했는데, 생각보다 재미있어서 다음에는 인증을 붙여 보려고 해요.",
        "likes": [1, 2, 3, 4], "scraps": [4],
        "comments": [
            (2, "테스트는 어디까지 쓰셨어요? 저는 QA 쪽 준비 중이라 궁금해요."),
            (0, "컨트롤러 테스트 위주로 정상 응답과 400·404 오류를 하나씩 확인했어요. 서비스 테스트는 다음 목표예요!"),
            (4, "오류 응답 모양 고민하신 부분 공감돼요. 실험 기록 잘 보고 갑니다."),
        ],
    },
    {
        "author": 1, "board": "REVIEW", "role": 3,
        "title": "공공데이터로 작은 ETL 파이프라인 만들어 보기 후기",
        "body": "서울시 공공자전거 대여 데이터를 내려받아 정리하고, 하루 단위로 집계해 DB에 넣는 파이프라인을 만들어 봤어요.\n\n"
        "처음에는 파이썬 스크립트 하나로 시작했는데, 날짜 형식이 섞여 있어서 정제 단계를 따로 나눴어요. "
        "같은 날짜를 두 번 넣지 않도록 적재 전에 지우고 다시 넣는 방식도 써 봤습니다.\n\n"
        "데이터 엔지니어링이 어떤 일인지 감이 조금 잡혔어요. 다음에는 스케줄러로 매일 돌려 보려고 해요.",
        "likes": [0, 2, 4], "scraps": [0, 4],
        "comments": [
            (4, "공공데이터는 어디서 받으셨어요? 저도 해 보고 싶어요."),
            (1, "서울 열린데이터광장에서 받았어요. CSV로 바로 받을 수 있어서 시작하기 좋아요."),
        ],
    },
    {
        "author": 4, "board": "MENTOR_QA", "role": None,
        "title": "비전공자인데 백엔드와 데이터 엔지니어링 중에 고민돼요",
        "body": "비전공자로 6개월째 개발 공부를 하고 있어요. 서버 만드는 것도 재미있고, 데이터를 정리하는 것도 재미있어서 "
        "어느 쪽으로 준비할지 고민이에요.\n\n둘 다 조금씩 해 보는 게 나을까요, 아니면 하나를 먼저 정하는 게 나을까요? "
        "직접 해 보신 분들 이야기를 듣고 싶어요.",
        "likes": [0, 1, 3], "scraps": [],
        "comments": [
            (0, "저는 작은 실험을 하나씩 해 보고 기록을 비교해 봤어요. 해 보면 더 몰입되는 쪽이 보이더라고요."),
            (1, "데이터 엔지니어링도 결국 서버·DB 기초가 필요해서, 백엔드 기초를 먼저 해도 손해는 없었어요."),
        ],
    },
    {
        "author": 2, "board": "FREE", "role": None,
        "title": "QA 직무 준비하면서 테스트 케이스를 처음 써 본 날",
        "body": "로그인 화면 하나로 테스트 케이스를 써 봤는데 20개가 넘게 나왔어요. "
        "빈 값, 너무 긴 값, 틀린 비밀번호 여러 번, 잠금 뒤 로그인까지 생각하니 끝이 없더라고요.\n\n"
        "QA는 꼼꼼함만 필요한 줄 알았는데, 사용자가 어떻게 쓸지 상상하는 일이라는 걸 알게 됐어요.",
        "likes": [0, 4], "scraps": [],
        "comments": [(3, "로그인 화면 하나로 20개라니! 화면 만들 때 참고할게요.")],
    },
    {
        "author": 3, "board": "TEAM_RECRUIT", "role": 1,
        "title": "[팀 모집] 2주 동안 작은 웹 서비스를 같이 만들 백엔드 1명을 찾아요",
        "body": "프론트엔드를 준비하는 사람이에요. 2주 동안 독서 기록 서비스를 같이 만들 백엔드 한 분을 찾고 있어요.\n\n"
        "- 기간: 2주, 주 2번 온라인으로 맞춰 봐요\n- 화면: Vue로 제가 만들어요\n- 서버: 스프링이나 익숙한 걸로 자유롭게\n\n"
        "처음 협업해 보는 분도 괜찮아요. 댓글 남겨 주세요!",
        "likes": [0], "scraps": [0],
        "comments": [(0, "관심 있어요! CRUD API 만들어 본 경험이 있는데 같이 해 보고 싶어요.")],
    },
    {
        "author": 2, "board": "REVIEW", "role": 4,
        "title": "버그 리포트 10개 써 보기 실험 후기",
        "body": "자주 쓰는 앱 세 개를 골라 버그를 찾아 리포트를 10개 써 봤어요. 재현 순서, 기대 결과, 실제 결과를 나눠 쓰는 연습이 됐어요.\n\n"
        "처음 쓴 리포트는 다시 읽어 보니 재현이 안 될 만큼 대충이었어요. 마지막 리포트는 화면 캡처와 환경까지 적었습니다.",
        "likes": [1], "scraps": [4],
        "comments": [],
    },
    {
        "author": 3, "board": "REVIEW", "role": 2,
        "title": "화면 하나를 컴포넌트로 쪼개 본 실험 후기",
        "body": "300줄짜리 화면 하나를 컴포넌트 다섯 개로 나눠 봤어요. 어디서 나눌지가 제일 어려웠는데, "
        "\"이 부분만 따로 바뀌는가\"를 기준으로 삼으니 정리가 됐어요.\n\n나누고 나니 같은 카드를 다른 화면에서도 쓸 수 있게 됐어요.",
        "likes": [0, 2], "scraps": [],
        "comments": [(4, "나누는 기준이 도움 됐어요. 저도 해 볼게요.")],
    },
    {
        "author": 2, "board": "MENTOR_QA", "role": 4, "anonymous": True,
        "title": "QA 포트폴리오에는 무엇을 넣으면 좋을까요?",
        "body": "개발 포트폴리오는 프로젝트 위주로 만든다고 들었는데, QA는 무엇을 보여 줘야 할지 모르겠어요. "
        "테스트 케이스 문서나 버그 리포트를 넣어도 될까요?",
        "likes": [], "scraps": [],
        "comments": [(1, "직접 쓴 테스트 계획과 찾은 버그, 그 버그가 어떻게 고쳐졌는지까지 이어서 보여 주면 좋을 것 같아요.")],
    },
    {
        "author": 1, "board": "FREE", "role": None,
        "title": "이번 주 공부 기록: SQL 윈도 함수 정리",
        "body": "ROW_NUMBER, RANK, 누적 합을 예제로 정리했어요. 날짜별 누적 대여 수를 구하면서 처음으로 윈도 함수가 왜 필요한지 알았어요.",
        "likes": [4], "scraps": [4],
        "comments": [],
    },
    {
        "author": 4, "board": "FREE", "role": None, "anonymous": True,
        "title": "취준 3개월 차, 기록을 남기니 조금 덜 불안해요",
        "body": "매일 무엇을 했는지 1분씩 적고 있어요. 돌아보니 생각보다 한 게 많아서 조금 덜 불안해졌어요. 다들 어떻게 버티고 계세요?",
        "likes": [1, 2], "scraps": [],
        "comments": [(3, "저도 기록 시작했어요. 같이 힘내요!")],
    },
    {
        "author": 1, "board": "TEAM_RECRUIT", "role": 3,
        "title": "[스터디] 데이터 엔지니어링 기초 스터디 같이 하실 분",
        "body": "주 1번 온라인으로 SQL과 파이프라인 기초를 같이 공부할 분을 찾아요. 4주 동안 매주 작은 과제 하나씩 해 보려고 해요.",
        "likes": [4], "scraps": [],
        "comments": [(4, "참여하고 싶어요! 비전공자도 괜찮을까요?"), (1, "물론이에요. 기초부터 같이 해요.")],
    },
    {
        "author": 3, "board": "MENTOR_QA", "role": 1,
        "title": "백엔드 신입 면접에서 자주 나오는 질문이 궁금해요",
        "body": "프론트엔드를 준비하다가 백엔드도 같이 보고 있어요. 신입 백엔드 면접에서는 어떤 질문을 많이 받는지 궁금합니다.",
        "likes": [], "scraps": [],
        "comments": [(0, "제가 들은 건 HTTP 상태 코드, 트랜잭션, 인덱스 질문이 많았어요.")],
    },
]


def load_more():
    """추가 글 묶음(demo_community_more.json). 댓글은 (회원 번호, 내용) 쌍으로 바꿔서 DEMO_POSTS 와 같은 모양으로 돌려 준다."""
    try:
        with open(MORE_FILE, encoding="utf-8") as f:
            raw = json.load(f)
    except (OSError, ValueError) as e:
        raise Fail(f"추가 글 파일을 읽지 못했어요({MORE_FILE}): {e}")
    posts = []
    for p in raw:
        q = dict(p)
        q["comments"] = [tuple(c) for c in p.get("comments", [])]
        posts.append(q)
    return posts


def posts_of(set_name):
    """반영·정리할 글 목록. original 은 DEMO_POSTS, more 는 추가 묶음."""
    return load_more() if set_name == "more" else DEMO_POSTS


class Fail(Exception):
    """사전 점검 실패(종료 코드 2)."""


class ApiError(Exception):
    def __init__(self, status, code, message):
        super().__init__(f"{status} {code}: {message}")
        self.status, self.code = status, code


class Client:
    """세션 쿠키 + XSRF 헤더를 처리하는 작은 HTTP 클라이언트(회원 한 명당 하나)."""

    def __init__(self, base):
        self.base = base.rstrip("/")
        self.jar = http.cookiejar.CookieJar()
        self.opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.jar))

    def _xsrf(self):
        for c in self.jar:
            if c.name == "XSRF-TOKEN" and c.value:
                return c.value
        return None

    def call(self, method, path, body=None, ok=(200, 201, 204)):
        hdr = {"Accept": "application/json"}
        data = None
        if body is not None:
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
        if method != "GET" and _delay[0] > 0:
            time.sleep(_delay[0])
        return payload


# --ids 로 아이디 5개를 직접 정하면(예: test0001,...,test0005) 접두사 규칙 대신 이 값을 쓴다.
_ids_override = []
# --password-same-as-id 면 회원마다 비밀번호를 그 아이디로 쓴다(공용 비밀번호를 묻지 않는다).
# 가입(미리 보기·--apply)에서는 아이디가 가입 비밀번호 규칙을 지켜야 하고, --cleanup 은 로그인·탈퇴만 하므로 로그인 규칙만 본다.
_password_same_as_id = []
# 쓰기 요청 뒤에 쉬는 시간(초). --delay 로 바꾼다.
_delay = [0.1]


def pw_for(login_id, password):
    return login_id if _password_same_as_id else password


def login_ids(prefix):
    if _ids_override:
        return list(_ids_override)
    return [f"{prefix}_cm{i + 1}@example.com" for i in range(len(MEMBERS))]


def id_key(login_id):
    """DB 가 같은 아이디로 보는지 가리는 비교 키. 운영 MySQL 의 utf8mb4_0900_ai_ci 는 대소문자·악센트·전각을
    구분하지 않는다(Test0001 = test0001 = tést0001). 그 규칙을 casefold + NFKD 결합 문자 제거로 흉내 낸 근사다."""
    s = unicodedata.normalize("NFKD", login_id.casefold())
    return "".join(ch for ch in s if not unicodedata.combining(ch)).casefold()


def parse_ids(text):
    """--ids 값: 쉼표로 나눈 서로 다른 아이디 5개(각 100자 이하, 공백 없음). 틀리면 Fail.
    서로 다른지는 DB 비교 규칙(id_key)으로 본다. 대소문자만 다른 두 아이디를 받으면 첫 회원만 가입된 뒤 둘째가 409 로 멈춘다."""
    ids = [v.strip() for v in text.split(",") if v.strip()]
    if len(ids) != len(MEMBERS):
        raise Fail(f"--ids 는 서로 다른 아이디 {len(MEMBERS)}개를 쉼표로 적어 주세요(지금 {len(ids)}개).")
    seen = {}
    for v in ids:
        k = id_key(v)
        if k in seen:
            raise Fail(f"--ids 의 {seen[k]} 와 {v} 는 서버에서 같은 아이디예요(대소문자·악센트·전각 차이는 구분하지 않아요).")
        seen[k] = v
    bad = [v for v in ids if len(v) > 100 or any(ch.isspace() for ch in v)]
    if bad:
        raise Fail(f"쓸 수 없는 아이디: {', '.join(bad)} (100자 이하, 공백 없이).")
    return ids


def check_content(posts=None, others=()):
    """글 목록이 서버 규칙(PostDtos: 제목 100·본문 5000·댓글 1000자)과 이 스크립트 규칙에 맞는지 본다. 틀리면 코드 실수다.
    others 는 같이 쓰이는 다른 묶음이다. 지우기가 제목으로 찾으므로 묶음끼리도 제목이 겹치면 안 된다."""
    posts = DEMO_POSTS if posts is None else posts
    n = len(MEMBERS)
    titles = [p["title"] for p in posts]
    assert len(set(titles)) == len(titles), "제목이 겹쳐요(지우기가 제목으로 찾아요)"
    assert not set(titles) & {p["title"] for o in others for p in o}, "다른 묶음과 제목이 겹쳐요"
    for p in posts:
        assert p["board"] in ("REVIEW", "MENTOR_QA", "FREE", "TEAM_RECRUIT"), p["title"]
        assert not (p.get("anonymous") and p["board"] == "TEAM_RECRUIT"), "팀 모집 글은 익명이 안 돼요: " + p["title"]
        assert p["role"] is None or p["role"] in JOB_ROLES, p["title"]
        assert 0 < len(p["title"]) <= min(100, KEYWORD_MAX), p["title"]
        assert 0 < len(p["body"]) <= 5000, p["title"]
        assert 0 <= p["author"] < n, p["title"]
        for who in p["likes"] + p["scraps"]:
            assert 0 <= who < n, p["title"]
        assert p["author"] not in p["likes"], "글쓴이는 자기 글에 좋아요를 누르지 않아요: " + p["title"]
        assert len(set(p["likes"])) == len(p["likes"]) and len(set(p["scraps"])) == len(p["scraps"]), p["title"]
        for who, text in p["comments"]:
            assert 0 <= who < n and 0 < len(text) <= 1000, p["title"]


def expected_popular(posts=None, limit=3):
    """서버 인기글 규칙(좋아요 1개 이상, 좋아요 많은 순 → 조회수(모두 0) → 최신순)으로 예상한 제목. 나중에 만든 글이 최신이다.
    posts 는 만들어지는 순서대로 이어 붙인 글 목록이다(추가 묶음이면 원래 12개 뒤에 붙인다)."""
    posts = DEMO_POSTS if posts is None else posts
    ranked = sorted(
        ((len(p["likes"]), i, p["title"]) for i, p in enumerate(posts) if p["likes"]),
        key=lambda t: (-t[0], -t[1]),
    )
    return [(likes, title) for likes, _, title in ranked[:limit]]


SPECIALS = set(chr(c) for c in range(0x21, 0x7F) if not chr(c).isalnum())  # 공백 뺀 ASCII 특수문자 32개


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
    if not any(c in SPECIALS for c in pw):
        return "특수문자가 하나 이상 있어야 해요"
    return ""


def login_password_ok(pw):
    """로그인·탈퇴용. 가입 규칙 전에 만든 계정도 쓸 수 있도록 서버 로그인 검사(비어 있지 않고 UTF-8 72바이트 이하)만 본다."""
    return bool(pw) and len(pw.encode("utf-8")) <= 72


def read_password(for_signup):
    """시연 회원 비밀번호. 가입(--apply)이면 가입 규칙을, 정리(--cleanup)면 로그인 규칙만 본다."""
    pw = os.environ.get(PASSWORD_ENV)
    if not pw and sys.stdin.isatty() and sys.stdout.isatty():
        # 입력과 출력이 모두 터미널일 때만 묻는다(Windows 에서 입력만 보면 자동 실행에서 멈출 수 있다).
        pw = getpass.getpass("시연 회원 비밀번호(화면에 보이지 않아요): ")
    if not pw:
        raise Fail(f"비밀번호가 없어요. 환경 변수 {PASSWORD_ENV} 를 주거나 터미널에서 실행해 주세요.")
    if for_signup:
        problem = signup_password_problem(pw)
        if problem:
            raise Fail(f"비밀번호가 가입 규칙에 맞지 않아요: {problem}.")
    elif not login_password_ok(pw):
        raise Fail("비밀번호는 비어 있지 않고 UTF-8 72바이트 이하여야 해요.")
    return pw


def verify_new_members(base, ids, outbox):
    """새 회원의 이메일을 모두 인증하고, 그 인증이 담긴 클라이언트를 돌려 준다. 하나라도 이미 가입돼 있으면 Fail(아직 아무것도 안 만듦)."""
    clients, codes, taken = [], [], []
    for lid in ids:
        c = Client(base)
        try:
            code = signup_mail.request_code(c.call, outbox, lid)
        except RuntimeError as e:
            raise Fail(str(e))
        clients.append(c)
        codes.append(code)
        if code is None:
            taken.append(lid)
    if taken:
        raise Fail(f"이미 있는 아이디: {', '.join(taken)}. 이미 반영했으면 다시 할 일이 없어요. "
                   "새로 하려면 다른 --prefix 나 --ids 를 주세요(탈퇴한 아이디도 다시 쓸 수 없어요).")
    for c, lid, code in zip(clients, ids, codes):
        signup_mail.confirm_code(c.call, lid, code)
    return clients


def check_roles(base):
    data = Client(base).call("GET", "/api/job-roles") or {}
    names = {r.get("id"): r.get("name") for r in data.get("content", [])}
    wrong = [f"{i}={names.get(i)!r}(기대 {n!r})" for i, n in JOB_ROLES.items() if names.get(i) != n]
    if wrong:
        raise Fail("직무 이름이 예상과 달라요: " + ", ".join(wrong))


def login(base, login_id, password):
    c = Client(base)
    c.call("POST", "/api/auth/login", {"loginId": login_id, "password": password})
    return c


def print_plan(prefix, posts, existing=False, popular_posts=None):
    ids = login_ids(prefix)
    print(f"시연 회원 {len(MEMBERS)}명" + (" (기존 계정으로 로그인, 새로 가입하지 않음)" if existing else ""))
    for lid, m in zip(ids, MEMBERS):
        print(f"  {'=' if existing else '+'} {lid} ({m['nickname']})")
    boards = {}
    for p in posts:
        boards[p["board"]] = boards.get(p["board"], 0) + 1
    print(f"글 {len(posts)}개 ({', '.join(f'{b} {n}' for b, n in boards.items())})")
    for p in posts:
        mark = " [익명]" if p.get("anonymous") else ""
        print(f"  + {p['title']} ({p['board']}, {MEMBERS[p['author']]['nickname']}{mark}, 좋아요 {len(p['likes'])})")
    print(f"댓글 {sum(len(p['comments']) for p in posts)}개, 좋아요 {sum(len(p['likes']) for p in posts)}개, "
          f"스크랩 {sum(len(p['scraps']) for p in posts)}개")
    print("예상 인기글(최근 7일 좋아요순" + (", 원래 12개 글이 이미 있다고 보고 합침" if popular_posts is not None else "") + "):")
    for rank, (likes, title) in enumerate(expected_popular(popular_posts or posts), 1):
        print(f"  {rank}. {title} (좋아요 {likes})")


def prepare_existing(base, prefix, password, posts):
    """--existing 사전 점검. 회원마다 한 번씩만 로그인해(하나라도 안 되면 거기서 멈춤) 그 세션을 돌려 주고,
    posts 의 제목이 이 회원들의 글로 이미 있으면 멈춘다. 실패하면 Fail(종료 코드 2)이고 아직 아무것도 만들지 않았다."""
    clients = []
    for lid in login_ids(prefix):
        try:
            clients.append(login(base, lid, pw_for(lid, password)))
        except ApiError as e:
            raise Fail(f"{lid} 로그인이 안 돼요({e.status} {e.code}). 아이디·비밀번호를 확인해 주세요. 아무것도 만들지 않았어요.")
    dup = []
    for p in posts:
        page = clients[0].call("GET", f"/api/posts?keyword={urllib.parse.quote(p['title'][:KEYWORD_MAX])}&size=50") or {}
        for item in page.get("content", []):
            if item.get("title") != p["title"]:
                continue
            if any((c.call("GET", f"/api/posts/{item['id']}") or {}).get("mine") for c in clients):
                dup.append(p["title"])
                break
    if dup:
        raise Fail(f"이 회원들의 글로 이미 있는 제목이 {len(dup)}개 있어요(예: {dup[0]}). 이미 반영했으면 다시 할 일이 없어요.")
    return clients


def apply(base, prefix, password, posts, clients=None, verified=None):
    ids = login_ids(prefix)
    if clients is None:
        clients = []
        for lid, m, member in zip(ids, MEMBERS, verified):
            member.call("POST", "/api/users", {"loginId": lid, "password": pw_for(lid, password), "name": m["name"],
                                             "nickname": m["nickname"],
                                             # 가입 필수 약관 동의(12/21, 서버 TERMS_NOT_AGREED)
                                             "agreeTerms": True, "agreePrivacy": True}, ok=(201,))
            clients.append(login(base, lid, pw_for(lid, password)))
            print(f"  가입: {lid} ({m['nickname']})")
    post_ids = []
    for p in posts:
        body = {"boardType": p["board"], "jobRoleId": p["role"], "title": p["title"], "body": p["body"],
                "anonymous": bool(p.get("anonymous"))}
        r = clients[p["author"]].call("POST", "/api/posts", body, ok=(201,))
        post_ids.append(r["id"])
        print(f"  글: id {r['id']} {p['title']}")
    for pid, p in zip(post_ids, posts):
        for who, text in p["comments"]:
            clients[who].call("POST", f"/api/posts/{pid}/comments", {"body": text}, ok=(201,))
        for who in p["likes"]:
            r = clients[who].call("POST", f"/api/posts/{pid}/like")
            if not r.get("liked"):
                raise ApiError(200, "LIKE_TOGGLED_OFF", f"글 {pid} 좋아요가 취소됐어요(이미 눌려 있었음)")
        for who in p["scraps"]:
            r = clients[who].call("POST", f"/api/posts/{pid}/scrap")
            if not r.get("scrapped"):
                raise ApiError(200, "SCRAP_TOGGLED_OFF", f"글 {pid} 스크랩이 취소됐어요(이미 되어 있었음)")
    print("  댓글·좋아요·스크랩을 남겼어요.")
    # 인기글 API(PR #704)가 아직 없는 서버면 확인만 건너뛴다. 반영은 이미 끝났다.
    try:
        popular = Client(base).call("GET", "/api/posts/popular")
    except ApiError as e:
        print(f"인기글 확인은 건너뜀({e.status} {e.code}): 서버에 인기글 API 가 아직 없을 수 있어요.")
        return
    if isinstance(popular, list):
        print("지금 인기글:")
        for rank, item in enumerate(popular, 1):
            print(f"  {rank}. {item.get('title')} (좋아요 {item.get('likeCount')})")


def cleanup(base, prefix, password, keep_accounts, posts):
    titles = {p["title"] for p in posts}
    for lid in login_ids(prefix):
        try:
            c = login(base, lid, pw_for(lid, password))
        except ApiError as e:
            print(f"  건너뜀: {lid} 로그인 안 됨({e.status} {e.code})")
            continue
        removed = 0
        for title in sorted(titles):
            q = urllib.parse.quote(title[:KEYWORD_MAX])
            page = c.call("GET", f"/api/posts?keyword={q}&size=50") or {}
            for item in page.get("content", []):
                if item.get("title") != title:
                    continue
                if (c.call("GET", f"/api/posts/{item['id']}") or {}).get("mine"):
                    c.call("DELETE", f"/api/posts/{item['id']}", ok=(204,))
                    removed += 1
        print(f"  {lid}: 글 {removed}개 지움")
        if not keep_accounts:
            c.call("DELETE", "/api/users/me", {"password": pw_for(lid, password)}, ok=(204,))
            print(f"  {lid}: 탈퇴")


def recovery_hint(set_name, existing):
    """--apply 가 도중에 멈췄을 때 지우는 방법. 고른 묶음(set_name)과 계정 방식(existing)에 맞춘다(PR #766 Codex).
    기존 계정이면 회원을 남기고 같은 명령으로 다시 하고, 새 회원이면(원래 묶음만) 탈퇴까지 하고 다른 아이디로 다시 한다."""
    if existing:
        return (f"--cleanup --set {set_name} --keep-accounts 를 같은 --ids·비밀번호 옵션으로 실행해 이 묶음의 글만 지운 뒤 "
                "같은 명령으로 다시 실행해 주세요(회원은 남겨요).")
    return "--cleanup 으로 지운 뒤(회원도 탈퇴) 다른 --prefix 나 --ids 로 다시 실행해 주세요."


def main(argv=None):
    ap = argparse.ArgumentParser(description="시연용 커뮤니티 글 준비 (12/21 QA 5번). 기본은 미리 보기.")
    ap.add_argument("--base-url", required=True, help="서버 주소, 예: http://localhost:8080")
    ap.add_argument("--prefix", default=DEFAULT_PREFIX, help=f"시연 회원 아이디 접두사(기본 {DEFAULT_PREFIX} → {DEFAULT_PREFIX}_cm1~5)")
    mode = ap.add_mutually_exclusive_group()
    mode.add_argument("--apply", action="store_true", help="실제로 가입·작성한다(없으면 미리 보기)")
    mode.add_argument("--cleanup", action="store_true", help="시연 글을 지우고 시연 회원을 탈퇴시킨다")
    ap.add_argument("--keep-accounts", action="store_true", help="--cleanup 에서 시연 회원은 남긴다")
    ap.add_argument("--password-same-as-id", action="store_true",
                    help="회원마다 비밀번호를 그 아이디로 쓴다(공용 비밀번호를 묻지 않음). 가입(미리 보기·--apply)은 아이디가 가입 비밀번호 규칙을 지켜야 하고, --cleanup 은 로그인 규칙만 본다")
    ap.add_argument("--set", dest="set_name", choices=("original", "more"), default="original",
                    help="반영·정리할 글 묶음. original=처음 12개(기본), more=추가 60개(demo_community_more.json)")
    ap.add_argument("--existing", action="store_true",
                    help="회원을 새로 가입시키지 않고 --ids 로 준 기존 계정으로 로그인해서 쓴다(--apply 때 로그인·제목 중복을 먼저 점검)")
    ap.add_argument("--mail-outbox", help="새 회원 가입(--apply)용: 로컬 백엔드의 MAIL_OUTBOX_DIR 폴더")
    ap.add_argument("--delay", type=float, default=_delay[0], help="쓰기 요청마다 쉬는 시간(초, 기본 %(default)s)")
    ap.add_argument("--ids", help=f"시연 회원 아이디 {len(MEMBERS)}개를 쉼표로 직접 정한다(예: test001,...,test005). 주면 --prefix 는 쓰지 않는다")
    a = ap.parse_args(argv)
    check_content()
    _delay[0] = max(0.0, a.delay)
    try:
        posts = posts_of(a.set_name)
        if a.set_name == "more":
            check_content(posts, others=(DEMO_POSTS,))
    except Fail as e:
        print(f"[멈춤] {e}", file=sys.stderr)
        return 2
    # 추가 묶음의 인기글 예상은 원래 12개가 이미 있다고 보고 합쳐서 계산한다.
    popular_posts = DEMO_POSTS + posts if a.set_name == "more" else None
    if a.existing and not a.ids:
        print("[멈춤] --existing 은 기존 계정의 아이디를 --ids 로 같이 줘야 해요.", file=sys.stderr)
        return 2
    if a.set_name == "more" and not a.cleanup and not a.existing:
        # 추가 묶음은 원래 12개를 쓴 회원 위에 얹는 글이다. 새 회원으로 쓰면 실패 때 정리할 길이 꼬인다
        # (추가 묶음 정리는 회원을 남기고, 원래 묶음 정리는 이 글을 찾지 않는다. PR #766 Codex).
        print("[멈춤] 추가 묶음(--set more)은 기존 계정으로만 써요. --existing 과 --ids 를 같이 주세요.", file=sys.stderr)
        return 2
    if a.cleanup and a.set_name == "more" and not a.keep_accounts:
        print("[멈춤] 추가 묶음만 지울 때는 --keep-accounts 를 같이 주세요(회원을 탈퇴시키면 원래 12개 글의 글쓴이도 사라져요).", file=sys.stderr)
        return 2
    if a.ids:
        try:
            _ids_override[:] = parse_ids(a.ids)
        except Fail as e:
            print(f"[멈춤] {e}", file=sys.stderr)
            return 2
    new_members = not a.existing and not a.cleanup
    if new_members:
        if any("@" not in v for v in login_ids(a.prefix)):
            print("[멈춤] 새로 가입할 때 아이디는 이메일 주소여야 해요(예전 아이디는 --existing 으로만 써요).", file=sys.stderr)
            return 2
        if a.apply and not a.mail_outbox:
            print("[멈춤] 새 회원 가입에는 이메일 인증이 필요해요. 로컬 백엔드를 MAIL_OUTBOX_DIR 로 띄우고 같은 폴더를 --mail-outbox 로 "
                  "주거나, 화면에서 가입한 계정을 --existing --ids 로 써 주세요.", file=sys.stderr)
            return 2
    if a.password_same_as_id:
        if a.cleanup or a.existing:
            bad = [v for v in login_ids(a.prefix) if not login_password_ok(v)]
            rule = "비어 있지 않고 UTF-8 72바이트 이하(로그인 규칙)"
        else:
            bad = [v for v in login_ids(a.prefix) if signup_password_problem(v)]
            rule = "가입 비밀번호 규칙(8~20자, 대문자·소문자·숫자·특수문자 포함, 공백·한글 불가)"
        if bad:
            print(f"[멈춤] 비밀번호를 아이디와 같게 하려면 아이디가 {rule}을 지켜야 해요: {', '.join(bad)}", file=sys.stderr)
            return 2
        _password_same_as_id.append(True)

    try:
        if a.cleanup:
            print(f"== 시연용 커뮤니티 정리: {', '.join(login_ids(a.prefix))}")
            cleanup(a.base_url, a.prefix, None if _password_same_as_id else read_password(False), a.keep_accounts, posts)
            print("끝났어요.")
            return 0
        print(f"== 시연용 커뮤니티 준비({a.set_name}): {'반영' if a.apply else '미리 보기(아무것도 바꾸지 않음)'}")
        print_plan(a.prefix, posts, a.existing, popular_posts)
        check_roles(a.base_url)
        if not a.apply:
            if a.existing:
                print("기존 계정 로그인과 제목 중복 점검은 --apply 때 해요.")
            else:
                print("아이디가 이미 있는지는 --apply 때 확인해요(--mail-outbox 필요).")
            print("미리 보기만 했어요. 반영하려면 --apply 를 붙여 다시 실행해 주세요.")
            return 0
        password = None if _password_same_as_id else read_password(not a.existing)
        existing_clients = prepare_existing(a.base_url, a.prefix, password, posts) if a.existing else None
        verified = None if a.existing else verify_new_members(a.base_url, login_ids(a.prefix), a.mail_outbox)
    except Fail as e:
        print(f"[멈춤] {e}", file=sys.stderr)
        return 2
    except ApiError as e:
        print(f"[오류] {e}", file=sys.stderr)
        return 1

    try:
        apply(a.base_url, a.prefix, password, posts, existing_clients, verified)
    except (ApiError, Fail) as e:
        print(f"[오류] {e}. 여기까지 반영됐어요. {recovery_hint(a.set_name, a.existing)}", file=sys.stderr)
        return 1
    print("끝났어요.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
