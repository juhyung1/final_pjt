공고 40건 CSV(job_posting·posting_requirement 칸)와 초기 데이터를 둔다.

| 폴더 | 내용 | Git |
|---|---|---|
| `raw/` | 공공데이터 원본 CSV | 제외 (용량) |
| `scripts/` | 원본 → 시드 변환 스크립트 | 포함 |
| `seed/dictionary_v1/` | 역량 사전 v1 시드 (CSV 5개 + `seed_dictionary_v1.sql`) | 포함 |
| `seed/postings_v1/` | 공고 40건 (W2-01). `postings_meta.csv` + `bodies/NN.txt` → `job_posting.csv`, `seed_postings_v1.sql` | 포함 |
| `seed/requirements_v1/` | 공고 40건의 요구 역량·기술 (`extract-v5` 추출 결과 + 사람 정답 필터) → `seed_requirements_v1.sql` | 포함 |
| `seed/skill_alias_v1/` | 대표 기술·별칭 시드와 수동 검수 목록 (`seed_skill_alias_v1.sql`) | 포함 |
| `perf/` | NF1303 p95 측정용 시드(공고·글·경험 1,000건)·정리 SQL·측정 스크립트 (WT-03). 측정 전용 DB에서만 쓴다 | 포함 |

## 공고 40건 (`seed/postings_v1/`)

- 직무별 10건(백엔드·프론트엔드·데이터 엔지니어링·QA). 회사 채용 페이지에서 2026-12-01에 골랐다. 출처는 `source_url`에 있다.
- 본문은 `bodies/<id 두 자리>.txt`에 원문 그대로 붙여 넣는다. 지원 방법·담당자 연락처·이메일·전화번호는 지운다.
- 조정용(TUNE)·평가용(EVAL)은 스크립트가 직무별 5·5로 나눈다(고정 시드). 평가용 본문은 최종 평가 전에 프롬프트 조정에 쓰지 않는다.
- 학습·평가용 데이터다. 공고 본문의 권리는 각 회사에 있다.

```
python -I data/scripts/build_postings_v1.py
```

본문이 비었거나 이메일·전화번호가 남아 있으면 시드를 만들지 않고 해당 id를 알려 준다.

## 공고 40건 요구 역량·기술 (`seed/requirements_v1/`)

- 새 DB에는 기술·요구 역량이 0건이라 기술 검색·공백 분석·추천 일치율이 비어 보인다. 시연용으로 공고 40건(조정용 20 + 평가용 20)을 채운다.
- 입력은 `eval/extract_tune/extract-v5`·`eval/extract_eval/extract-v5`의 검사 통과 항목이다. 서버의 저장 규칙(기술 이름 대소문자 무시로 찾기·없으면 만들기, 공고 안 같은 기술 한 번)을 그대로 따른다.
- 사람 정답이 있는 30건(평가용 20 + 조정용 10)은 정답에 있는 기술만 넣고 유형도 정답을 따른다. 기술 이름은 `eval_extract.py`의 정규화·별칭과 A3 기술 별칭(`skill_alias_manual.csv`의 AUTO)으로 맞춘다. 정답이 없는 조정용 10건과 역량만 있는 항목은 v5 그대로다. 자세한 규칙·숫자: [결정 기록](../docs/juhyung1/decisions/2026-12-03-조정용-요구역량-시드.md#1205-40건-갱신-extract-v5--사람-정답-필터)
- 검수 상태는 `APPROVED`로 넣지만 항목마다 사람이 승인한 것은 아니다.
- 기술의 역량은 그 기술이 처음 나온 AI 항목의 역량을 쓴다. 다만 `requirements_v1/skill_competency_manual.csv`(수동 지정표)에 있는 기술은 지정표의 역량을 쓴다. 지정표는 AI가 엉뚱한 역량에 묶은 기술 22개를 바로잡는다(예: Jira가 데이터 수집 시스템 개발, Figma가 애플리케이션 테스트 수행에 묶여 있었다). 지정표에 있는 기술은 시드에 `UPDATE` 문도 함께 들어간다. 그래서 지금 04번이 이미 들어간 DB에 04번과 05번을 차례로 한 번 더 넣으면, 역량만 바로잡히고 기술·요구 행 수는 그대로다(12/10 빈 DB 시험: 기술 120개·요구 349행 유지). 04번만 넣으면 05번이 합쳐 둔 별칭 기술 4개(Nest.js·pyspark·React-Query·Tanstack Query)와 그 요구 4행이 다시 생긴다. 역량 사전에 없는 역량 id가 있으면 스크립트가 멈춘다. 지정표에 있는데 시드에 없는 기술 이름이 있으면 기본 실행에서는 오타로 보고 멈춘다. `--tune-only`·`--no-gold-filter`는 입력이 달라 그 기술을 건너뛰고 이름을 출력한다. 고른 기준과 한계: [결정 기록](../docs/juhyung1/decisions/2026-12-10-기술-역량-수동-지정.md)
- 평가용 정답(`labels.csv`)에 평가용 20건이 모두 있어야 스크립트가 실행된다.
- `requirements_v1/requirement_exclusion_manual.csv`(사람이 뺀 요구)에 있는 줄은 검수 상태 `EXCLUDED`로 넣는다. 근거 문장과 맞지 않는다고 사람이 확인한 태그다(12/12 QA 결정 D-23 태그 점검: 공고 35의 UI/UX 요구 분석). 공고 id·역량(또는 기술)·인용 시작 위치로 찾고, 안 맞는 줄이 있으면 스크립트가 멈춘다. 이미 시드가 들어간 DB를 위해 같은 내용의 `UPDATE`도 시드 끝에 쓰고, 운영 DB는 `backend/migrations/2026-12-12-qa-posting-tag-exclusion.sql`이 반영한다.
- 여러 번 넣어도 중복되지 않지만, 이전 시드가 넣은 행은 지워지지 않는다. 04번·05번 시드는 새 DB를 처음 띄울 때(`docker-entrypoint-initdb.d`) 넣는 용도다. 이미 이전 04번(조정용 20건·extract-v4)이 들어 있는 DB에 새 04번을 얹으면 이전 요구 행이 남아 섞인다(로컬 시험: 요구 388행). 시드를 새로 맞추려면 저장소 루트에서 `docker compose down -v`로 볼륨까지 지우고 `docker compose up -d`로 다시 띄운다.
- 05번(`skill_alias_v1/seed_skill_alias_v1.sql`)만 다시 넣는 것은 안전하다. 여러 번 넣어도 결과가 같고 이전 05번 위에 얹어도 오류가 없다. 다만 이전 05번이 넣은 별칭 중 새 05번에 없는 것은 지워지지 않는다.
- 05번은 요구 시드에 없는 대표 기술 5개(Vue·Angular·OAuth 2.0·WebSocket·OpenID Connect, `skill_alias_v1/skill_extra.csv`)를 먼저 만들고 그 별칭을 붙인다(12/11). 이미 쓰던 DB에는 `backend/migrations/2026-12-11-representative-skill-alias.sql`이 같은 줄을 넣는다. 추출이 이미 만든 표기 변형 기술(`Vue.js`·`OAuth2`·`웹소켓` 등)은 대표 기술로 합친다. 고른 이유: [A3 결정 기록](../docs/juhyung1/decisions/2026-12-04-A3-기술명-정규화.md#1211-대표-기술-5개-추가-빠진-별칭-11개-되살리기)

```
python -I -X utf8 data/scripts/build_requirements_tune_v1.py   # 옵션: --version extract-v5(기본) · --no-gold-filter · --tune-only
```

## 원본 받기 (`raw/`에 그대로 둔다)

- 한국산업인력공단 직무능력은행 NCS분류별 계좌 통계 정보 (공공데이터포털, 2025-09-14 기준) → `한국산업인력공단_직무능력은행 NCS분류별 계좌 통계 정보_20250914.csv`
- 한국고용정보원 구인표준직무기술서 (공공데이터포털, 2025-09-01 기준) → `한국고용정보원_구인표준직무기술서_20250901.csv`

## 시드 다시 만들기

```
python -I data/scripts/build_dictionary_v1.py
```

선정 기준과 직무별 역량은 `docs/08_역량사전_v1.md`에 있다. 시드 파일은 직접 고치지 않고 스크립트를 고친 뒤 다시 만든다.

## 시연용 챌린지 (QA 결정 D-15)

챌린지는 만든 운영자(`created_by`)가 꼭 있어야 해서 시드나 마이그레이션으로 넣지 않는다. 운영자 계정으로 API를 부르는 스크립트를 쓴다.

```
export DEMO_ADMIN_PASSWORD='<운영자 비밀번호>'   # 없으면 터미널에서 묻는다
python -I data/scripts/demo_challenges.py --base-url <서버 주소> --login-id <운영자 아이디>           # 미리 보기
python -I data/scripts/demo_challenges.py --base-url <서버 주소> --login-id <운영자 아이디> --apply   # 반영
```

- 챌린지 목록은 [`seed/demo_challenges/challenges.json`](seed/demo_challenges/challenges.json)에, 이미지(webp)는 같은 폴더에 둔다. 챌린지마다 자기 시작일·종료일을 쓴다.
- 제목이 `[QA 테스트]`로 시작하는 챌린지를 지우고(`--keep-qa`로 끔), 같은 제목이 없는 것만 이미지와 함께 연다. 같은 제목이 이미 있는데 이미지가 없으면 이미지만 넣고(참여·인증은 그대로), 이미지가 있으면 그대로 둔다. 두 번 실행해도 중복되지 않는다.
- JSON의 칸·날짜가 잘못되거나 이미지 파일이 없으면 서버에 요청하기 전에 멈춘다(종료 2).
- 이미지만 넣기는 `PUT /api/challenges/{id}/image`를 쓰므로 이 API가 배포된 서버에서 실행한다.
- 12/14에 확정한 두 챌린지("12월 백엔드 실습 5번 기록하기", "QA 테스트 케이스 3개 직접 써 보기")의 내용 이유는 [D-15 결정](../docs/juhyung1/decisions/2026-12-12-D-15-시연용-챌린지-준비.md) 4절.
- 운영 서버에 실행하는 것은 운영자 계정을 가진 사람이 한다.
- 네트워크 없이(이 컴퓨터의 가짜 서버로) 하는 시험: `python -I data/scripts/test_demo_challenges.py`.

## 시연용 커뮤니티 글 (12/21 QA 5번)

글은 글쓴이 회원이 꼭 있어야 하고 인기글(최근 7일 좋아요순)에는 다른 회원의 좋아요가 필요해서, 시연 회원을 API로 가입시키고 그 회원들로 쓴다(사용자 결정). DB에 직접 쓰지 않는다.

```
export DEMO_COMMUNITY_PASSWORD='<시연 회원 비밀번호, 8~20자·대문자·소문자·숫자·특수문자 포함>'   # 없으면 터미널에서 묻는다(--cleanup 은 가입 규칙을 걸지 않는다)
python -I data/scripts/demo_community.py --base-url <서버 주소>             # 미리 보기(비밀번호 필요 없음)
python -I data/scripts/demo_community.py --base-url <서버 주소> --apply --mail-outbox <폴더>   # 반영(새 회원 가입은 MAIL_OUTBOX_DIR 로 띄운 로컬에서만)
python -I data/scripts/demo_community.py --base-url <서버 주소> --cleanup   # 시연 글 지우기 + 시연 회원 탈퇴
# 아이디를 직접 정할 때: --ids a,b,c,d,e (5개, 새로 가입할 때는 이메일). 회원마다 비밀번호를 아이디로 둘 때: --password-same-as-id (기존 계정의 --existing·--cleanup 에 쓴다)
```

- 이메일 가입(12/22): 새 회원 아이디는 이메일이고 가입에 메일 인증 번호가 필요하다. 새로 가입시키는 반영은 로컬 백엔드를 `MAIL_OUTBOX_DIR` 로 띄우고 `--mail-outbox` 에 같은 폴더를 줄 때만 된다. 운영 서버에서는 화면에서 가입한 계정을 `--existing --ids` 로 쓴다. 12/22 전에 `demo_cm1` 같은 아이디로 만든 회원을 지우거나 쓰려면 `--ids` 로 직접 준다.
- 시연 회원 5명(`demo_cm1@example.com`~`demo_cm5@example.com`, `--prefix`로 바꿈)이 네 게시판에 글 12개, 댓글 15개, 좋아요 20개, 스크랩 6개를 남긴다. 아이디가 하나라도 이미 있으면 멈춘다(두 번 실행해도 중복되지 않는다).
- 작성 시각은 실행한 때다. 인기글은 최근 7일 안에 쓴 글만 보이므로 시연일(12/24) 전 7일 안에 반영한다. 예상 인기글은 미리 보기에 나온다.
- `--cleanup`은 시연 회원이 쓴 글 중 제목이 스크립트 목록과 같은 글만 지우고(그 글의 댓글·좋아요·스크랩도 지워진다) 회원을 탈퇴시킨다. 탈퇴한 아이디는 다시 쓸 수 없어 다시 만들려면 다른 `--prefix`를 준다.
- 가입 비밀번호 규칙(12/21 QA 3차: 8~20자, 대문자·소문자·숫자·특수문자 포함)은 미리 보기·`--apply`에만 건다. `--cleanup`은 로그인·탈퇴만 하므로 비어 있지 않고 UTF-8 72바이트 이하이면 되어서, 규칙 전에 만든 시연 회원(`test0001`~`test0005`, 비밀번호가 아이디와 같다)도 지울 수 있다.
- 추가 글 묶음(12/22): `--set more`는 글 60개·댓글 70개·좋아요 80개·스크랩 15개(`demo_community_more.json`)를 쓴다. 기본은 처음 12개다. 목록이 10개씩 여러 쪽으로 보이게 하려는 것이다.
  - `--set more`는 기존 계정으로만 쓴다. 반영·미리 보기에 `--existing`이 없으면 종료 2. `--apply`가 도중에 멈추면 고른 묶음에 맞는 정리 명령(`--cleanup --set <묶음> --keep-accounts`)을 알려 준다. 네트워크 없는 규칙 시험: `python -I data/scripts/test_demo_community.py`.
  - `--existing`: 회원을 새로 가입시키지 않고 `--ids`로 준 기존 계정(예: 운영의 `test0001`~`test0005`)으로 로그인해서 쓴다. `--apply`가 먼저 회원마다 한 번씩만 로그인하고(하나라도 안 되면 아무것도 만들지 않고 종료 2), 그 묶음의 제목이 이 회원들의 글로 이미 있어도 종료 2라서 두 번 실행해도 중복되지 않는다.
  - 지우기: `--cleanup --set more --keep-accounts`는 제목이 추가 묶음에 있는 글만 지우고 회원은 남긴다(`--set more` 정리는 `--keep-accounts`가 꼭 필요하다).
  - 예(운영 계정, 비밀번호가 아이디와 같음): `python -I data/scripts/demo_community.py --base-url <서버 주소> --set more --existing --ids test0001,test0002,test0003,test0004,test0005 --password-same-as-id --apply`. 쓰기 요청 사이에 0.1초 쉰다(`--delay`).
- 기록: [커뮤니티 시연 글](../docs/juhyung1/changes/2026-12-21-커뮤니티-시연-글.md). 운영 서버 반영은 아직 하지 않았다.
