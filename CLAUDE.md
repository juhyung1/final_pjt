# 제철 한 상 — 작업 안내 (Claude Code용)

SSAFY 16기 최종 관통 프로젝트(2인). 제철 식재료 지도 → 레시피 추천 → 내 레시피북 → 챌린지·커뮤니티.
기획·설계 문서: claude.ai 프로젝트 "최종관통프로젝트"의 문서와 `docs/` (api-contract.md, erd.md, conventions.md).

## 작업 위치
- 작업 폴더는 `C:\ssafy\pjt` 하나만 쓴다. 다운로드 폴더·`~/.m2` 등은 작업 경로로 쓰지 않는다.
- 당분간 노트북에서 계속 작업한다(2026-11-19 결정). 데스크톱 이전은 보류 — 옮길 때는 아래 '데스크톱 이전' 참고.
- 구조: `backend/`(Spring Boot 3.5, Java 17, MyBatis) · `frontend/`(Vue 3 + Vite) · `db/` · `data/` · `docs/`

## 실행
- DB: MySQL **8.4**. (노트북은 서비스 MYSQL84를 쓰고, 같이 깔린 MySQL 26.7(MYSQL267)은 켜지 않음)
  - 앱 계정은 `application.yml` 기본값(jecheol). DB를 새로 만들 때: `db/schema.sql` → `db/dev-users.sql` → `db/seed-data.sql` (root로 실행). 예시 챌린지가 필요하면 `db/dev-challenges.sql`도
  - 개발 계정: admin / member1 / member2 (비밀번호는 `db/dev-seed.sql` 주석)
- 백엔드: STS에서 Run As → Spring Boot App (8080). 테스트: Run As → JUnit Test 또는 `mvn test`
- 통합 점검: `node scripts/smoke-test.mjs [서버주소] [--challenge]` — 임시 회원으로 가입→알레르기→추천→레시피북→글·댓글→팔로우(→챌린지) 흐름을 돌고 탈퇴로 정리(배포 직후 확인용). 탈퇴한 임시 회원 행은 남으니 노트북 DB에서는 지워 둠
- 프론트: `cd frontend && npm run dev` (5173, /api는 8080으로 프록시. `API_PROXY_TARGET` 환경변수로 바꿀 수 있음). 키는 레포 루트 `.env`(`VITE_KAKAO_MAP_JS_KEY`, 커밋 금지)

## 규칙
- 원격: GitLab `https://lab.ssafy.com/s16g15b99/08/final_pjt.git`, 브랜치 `master`(2026-11-19 첫 push). 커밋 메시지 형식: `feat|fix|docs|refactor|test|chore: 요약 (#이슈)`
- 2026-11-19부터 Claude는 커밋·push를 하지 않는다. 작업은 노션에 기록하고, 커밋할 내용(메시지·파일·명령)은 `.local/pending-commits.md`에 정리해 사용자가 직접 커밋한다
- 비밀값(.env, application-local.yml, .local/)은 커밋하지 않는다.
- 기능 하나를 끝내면 노션 "제철 한 상 — 최종 관통 프로젝트" > 할 일 DB에 작업 내용을 기록한다(회의 내용은 사용자가 말할 때만).
- API를 바꾸면 `docs/api-contract.md`도 함께 고친다. 패키지 구조는 기능별 controller / service / mapper / dto (season, member 참고).
- 응답·설명은 한국어로.

## 데이터
- 원본은 `data/raw/`(커밋 안 함), 정리본은 `data/processed/`, 사람이 고치는 큐레이션은 `data/curation/`.
- 시드 다시 만들기: `data/README.md`의 두 줄 명령 (`parse_foodmonth.py` → `build_seed_sql.py`).

## 진행 상황 (2026-11-24, 전체 점검까지)
- 완료: 공공데이터 수집·적재(재료 372, 레시피 617, 산지 43종 105행 — 2026-11-24 임산물 지리적표시·제주 감귤 추가, 알레르기 19), 제철 지도(카카오맵 핀·지역 선택), 로그인·회원가입(JWT, 내 정보·알레르기 설정·탈퇴), 재료 상세·자동완성(MAP-03), 레시피 목록·상세·보유 재료 추천·알레르기 판정(REC-01·ALL-01), 내 레시피북(복사·작성·수정·삭제), 챌린지(목록·상세·운영자 등록/삭제·참여·달성도·인증 후기 목록), 커뮤니티(게시판 자유/후기·글쓰기·수정·삭제·댓글, 챌린지 인증 후기 쓰기), 팔로우·공개 프로필(/members/:id, 팔로워·팔로잉 목록)
- 테스트: 2026-11-19 전체 51개 통과(기본 재료 제외 테스트 추가)(JwtProvider·UserControllerSecurity·SeasonController·SeasonAssembler·AllergyJudge·RecipeRanker·ChallengeStatus + PostService 10·CommentService 4·FollowService 8). 커뮤니티·팔로우는 서비스 단위 테스트(Mockito로 매퍼 대체)
- 브라우저 점검(2026-11-19, member1): 지도·재료 상세·레시피 목록/추천/상세·레시피북 담기/수정/삭제·챌린지 탭/참여/달성도·인증 후기·댓글·게시판·프로필/팔로우·내 정보 정상. Access 만료 후 자동 재발급도 확인(TTL 1분 임시 서버로 SPA 이동·새로고침 둘 다 401→refresh→재시도 성공). 점검 데이터는 지움
- 점검에서 나온 문제(2026-11-19 수정): ① 공공데이터 이미지 주소(nics.go.kr bsFileDownload.do)가 그쪽 404 페이지를 돌려줌 → `utils/image.js`(hasImage·markBroken)로 실패한 사진은 '사진 없음'과 같게 표시. 새 `<img>`는 `CoverImage`로(2026-11-24) ② 원문 괄호·구분자 오타로 잘못 쪼개진 재료 줄(레시피 3·6·11·194·411·557번) → `parse_foodmonth.py`의 TYPO_FIXES·close_parens로 보정, 시드 재생성. 노트북 DB는 6개 레시피 재료 줄만 갈아 끼움
- 화면 디자인 개편(2026-11-19, 커밋 5f451eb): '한지 위 밥상' 톤으로 공통 스타일·로고·헤더·푸터, 지도 화면 상단(계절 이름)·월 선택기, 재료/레시피 상세(첫 글자 표지·재료 카드·번호 조리 순서·팁 상자). 휴대폰 폭(390px)에서 헤더 2줄 정리, 레시피 검색·내 정보 가로 넘침 수정. 전 화면 데스크톱·휴대폰 폭 확인. 세부 디자인은 나중에 다시 손보기로 함
- 입력 폼 점검(2026-11-19, 커밋 122162f): ① 오류 안내가 폼 맨 위라 아래 저장 버튼을 눌러도 반응 없어 보임 → `utils/revealErrors.js`(useRevealErrors: 오류 상자로 스크롤, focusFirstInvalid: 회원가입 첫 잘못된 칸으로 이동). 새 폼도 이 방식으로 ② 챌린지 등록 재료 자동완성 목록이 Esc·다른 곳 클릭에도 안 닫혀 아래 버튼 클릭이 재료 선택으로 먹힘 → 닫히게 수정 ③ 레시피 작성 단계 번호 안 보임·소제목 테두리 걸침 ④ 휴대폰 폭 폼 카드 넘침 → `form.css`의 `.form-card`·`.field`에 `grid-template-columns: minmax(0, 1fr)`
- 세부 정리(2026-11-24): 브라우저 탭 제목을 화면별로(`router/index.js` afterEach가 `meta.title | 제철 한 상`으로 설정, 새 라우트에도 `meta.title`을 붙일 것), 쓰지 않는 `views/PlaceholderView.vue` 삭제
- 세부 점검 2차(2026-11-24, 코드 훑기·API 이상 입력·브라우저): 고침 — ① 띄어쓰기 없는 긴 제목·설명이 화면 밖으로 넘침(글·챌린지 상세 문서 폭 757→2,054px 등) → `main.css` 전역 `overflow-wrap: break-word`, flex/grid 안의 사용자 글은 따로(`RecipeBody` 두 칸 `minmax(0, …)`·재료명 `min-width: 0`, 내 레시피북 카드 제목·챌린지 인증 후기 제목 `overflow-wrap: anywhere`) ② 상세·작성 화면에서 상단 메뉴 강조 사라짐 → 라우트 `meta.nav`(map | recipes | challenges | board | my-recipes, 프로필은 board)로 헤더가 `is-current` 표시. **새 라우트에도 `meta.nav`를 붙일 것** ③ 범위를 넘은 페이지(`?page=99`)에서 글이 있어도 '글이 없어요'·페이지 버튼 없음 → `utils/paging.js`(pageFromQuery·overflowLastPage·replacePage)로 마지막 페이지로 바꿈(게시판·챌린지·레시피·내 레시피북) ④ 아주 큰 page(2147483647)에서 500 → 목록 page 1~10000(`@Max`), 계약서 0장·변경점 반영. 확인: 임시 서버 8081로 7개 목록 API 400, JUnit 51개 통과, 5173 브라우저(데스크톱·390px). STS 8080은 다시 실행해야 ④가 적용됨. 노션 '세부 점검 2차'
- 디자인 수정 1차(2026-11-24): ① 공공데이터 사진 주소(nics.go.kr bsFileDownload.do)가 전부 500이라 아예 요청하지 않고 표지로 → `utils/image.js`의 `DEAD_IMAGE_PATTERNS`·`coverMark`(앞의 [예시] 같은 대괄호는 빼고 첫 글자), 새 `components/common/CoverImage.vue`(사진이 있으면 img, 없거나 실패하면 첫 글자 표지, `tone`=id로 솔잎·감·미색 중 하나라 목록·상세가 같은 색, 챌린지는 `monthMark`로 시작 달 '11월'). 레시피 목록·내 레시피북·재료 상세(표지·레시피 카드)·레시피 상세·챌린지 목록·상세가 모두 이걸 씀 ② 챌린지 상세: 표지+제목·기간·대상 재료 칩, 아래 본문 | 오른쪽 참여 카드(목표·참여·남은 기간 숫자 칸, 달성도 막대, 참여하기/인증 후기 쓰기/운영자 삭제, 데스크톱은 따라 내려옴, 760px 이하 본문 위) ③ 지도: 전국 목록은 산지 있는 재료만 카드('📍 산지 N곳'), 산지 미확인 재료는 아래 '그 밖의 N월 제철 재료' 칩으로. `SeasonKakaoMap` 핀 묶기 — 화면에서 겹치는 핀을 가까운 것부터 합쳐 겹침이 없어질 때까지(글자 폭 어림), '귤 2곳'·'사과 외 4 · 8곳', 누르면 따로 보이는 가장 넓은 단계까지만 확대, 확대·축소마다 다시 묶음. 재료 상세 지도도 같음('산청군 외 1'). 카카오 `LatLngBounds`에는 getCenter가 없음(map.getCenter 사용). 확인: 5173 데스크톱·390px, 12월(귤·밤 묶음→확대 11단계), 11월(핀 22개→5개), `vite build`
- 디자인 수정 2차(2026-11-24): ④ 좁은 화면(글 상세·글쓰기·프로필·레시피 작성·챌린지 등록)이 왼쪽에 붙어 있던 것 → `margin-inline: auto`로 가운데 ⑤ 휴대폰 헤더: 주 메뉴 다섯이라 '내 레시피북'이 잘려 밀어야 보였음 → 주 메뉴 넷을 둘째 줄에 같은 폭으로, 레시피북은 첫 줄(아바타·로그아웃 옆, 휴대폰은 '레시피북'), 360px까지 한 줄 ⑥ 레시피 목록: 데스크톱 2~3칸(`minmax(min(100%, 300px), 1fr)`), 한 페이지 20→24개, 부족 재료는 두 줄까지 ⑦ 재료 상세 표지 옆: 제철 12달 띠(제철 달은 그 달 지도 링크, 이번 달은 감색 점)·'📍 대표 산지 N곳 · 🍽 레시피 N개'(누르면 그 칸으로) ⑧ 불러오기 실패 공통 `components/common/LoadError.vue`(안내 + [↻ 다시 시도], 없는 것·권한 없음은 `:retry="false"`라 버튼 없음, 돌아갈 링크는 슬롯). 지도·재료/레시피/챌린지/글/회원 상세·목록 5개·글쓰기/레시피 수정·알레르기 목록·내 정보(서버 꺼짐 → 다시 확인, 로그인 풀렸으면 로그인 화면)에 적용. 확인: 5173 데스크톱·390·360px, 서버 꺼진 경우는 임시 vite 5174(API_PROXY_TARGET=없는 포트)로 안내·다시 시도 요청 확인, `vite build`
- 커밋: 2026-11-19 작업까지 `28f2710`으로 push됨. 2026-11-24 작업 중 `4072771`(오류 화면 수정·탭 제목)·`7f32810`(작업 안내)·`9fc60a0`(겨울 산지 보강)은 사용자 요청으로 Claude가 로컬 커밋(push 안 함). 세부 점검 2차부터는 `.local/pending-commits.md`에 위에서부터 순서대로 정리(`docs/mvp.md`는 AI 설계 확정 전까지 커밋 보류)
- 다음 할 일: (먼저 아래 '▶ 다음 세션에서 바로 할 일' 1~8) ⓪ 배포 준비(운영 설정 파일·프론트 서빙 방식·운영 DB 생성 순서·배포 체크리스트. **배포 시점은 사용자가 먼저 말할 때까지 묻지 않는다**, 2026-11-24) ① AI 레시피 검색(계약 6장, 모델·키 미정 — 사용자가 정해야 진행) ② 디자인 세부 수정(사용자 의견 받아서 — 2026-11-24 제안 8가지는 1·2차로 모두 반영) ③ 상세 화면 탭 제목을 실제 이름으로(지금은 '게시글 | 제철 한 상'처럼 고정) ④ 시연 준비(12/24 전): 시연용 챌린지·후기·팔로우 데이터(예시 챌린지는 12/24에 진행 중 1개·예정 0개, 제목에 [예시]), 로그인 1분 설정, 작성 중 만료 시 내용 보존
- 검토할 것: 알레르기 '확인 필요'는 재료 미연결 줄 때문 — 2026-11-19 별칭 정리로 미연결 366줄 → 11줄(섞인 재료·제품마다 다른 것만 일부러 남김), 알레르기 1개 설정 시 '확인 필요' 레시피 200여 개 → 3~11개
- 빈 화면·오류 화면 점검(2026-11-24): 고침 — 서버 꺼짐 문구(`api/http.js` 빈 5xx·응답 없음 → "서버에 연결할 수 없습니다…"), 서버 꺼짐을 로그아웃으로 보지 않음(`stores/auth.js`: 401 등만 확정, 꺼졌으면 `restored=false`로 두고 화면 이동 때 뒤에서 재확인, 라우터는 모를 때 로그인 화면으로 안 보냄), 지도 실패를 '재료 없음'으로 안내하던 것, 라우트 id는 `:id(\\d+)`(새 상세 라우트도 이렇게), 없는 회원 링크. 남음 — 작성 중 로그인 만료 시 내용 잃음(발표 1분 설정 방식 정한 뒤, 12/24 전). 공통 [다시 시도] 버튼은 디자인 수정 2차에서 `LoadError`로 해결. 노션 '빈 화면·오류 화면 점검'. 배포 때 카카오 콘솔에 배포 도메인 등록 필요(127.0.0.1에서도 지도 안 뜸)
- 미결정: 팀원1·2 배정, 배포 환경. 첫 배포(원래 11/27)는 늦춰도 된다고 결정(2026-11-24) — 겨울 산지 데이터 보강을 먼저 함
- 산지 데이터 보강(2026-11-24): 1월 지도 핀 0개(1월 재료에 산지 데이터 없음)였던 문제. `data/curation/ingredient_regions.csv`에 산림청 임산물 지리적표시 25행(곶감·밤·대추·건대추·잣·표고·더덕·고사리·곤드레·죽순, URL은 forest.go.kr 품목별 등록 글, 글마다 대상지역·등록일 확인. 개별 글이 없는 밀양대추·완주곶감은 등록 현황('26.7) 글)과 제주 감귤 생산현황 4행(귤·한라봉 제주시·서귀포시, 2023년산) 추가 → 시드 재생성, 노트북 DB는 `ingredient_regions`만 교체. 핀 1월 0→8, 12월 2→7, 2월 3→7. 등록 현황 PDF('26.7)로 취소 6품목(악양대봉감·무주머루·인제곰취·횡성참숯·장수오미자·무주오미자) 확인 — 넣은 품목과 겹치지 않음. 제주고사리(제60호)·제주표고버섯(제63호)은 제주시/서귀포시 중 대상지역 미확인이라 뺌. 남음 — 공식 근거를 바로 못 찾은 겨울 재료: 시금치·브로콜리·모과·도토리·팥·동부(12월), 들깨·찹쌀(1월), 봄동·우엉·시래기·조(2월). 만두·요거트 같은 가공품은 산지 없는 게 맞음
- 발표 시연 설정(2026-11-24 결정, **아직 적용 안 함**): 시연 시간이 짧아 로그인 지속시간을 1분으로 줄여서 시연. 지금 값은 Access 30분(`app.jwt.access-ttl-minutes`)·Refresh 7일(`app.jwt.refresh-ttl-days`), 재발급 때 둘 다 새로 발급(마지막 사용부터 7일 유지). Access 1분은 설정만 바꾸면 됨(환경변수 `APP_JWT_ACCESS_TTL_MINUTES=1`도 가능). Refresh는 일 단위 설정이라 1분으로 하려면 분 단위 설정을 새로 만들어야 함

## ▶ 다음 세션에서 바로 할 일 (2026-11-24 전체 점검 결과, 배포·AI 제외)
점검 결과 정상: JUnit 51 통과, 통합 점검(`smoke-test.mjs --challenge`, 임시 8081) 20개 통과, 이상 입력 약 80건 500 없음·권한(남의 글/댓글 403, 남의 레시피 404, 운영자 API 403) 정상, `${}`·`v-html` 없음, DTO 길이 = DB 칸, 화면 27개 콘솔 오류 없음, 데이터 정합성 정상. 점검용 임시 회원(smoke·pa/pb)은 DB에서 지움.
시작 전: ⓐ `.local/pending-commits.md` 2번(37개 파일)을 사용자가 먼저 커밋했는지 확인 ⓑ STS 8080 재실행해야 page 상한 적용. 사용자는 5173에 member1(연근러버)로 로그인 중 — 브라우저는 읽기만
1. **조사 오류(꼭)** `frontend/src/views/recipe/RecipeListView.vue` 114행 `{{ ingredientName || '선택한 재료' }}로`, 129행 `…가` → "곶감로/곶감가". 받침 판별 유틸(`utils/josa.js`, (code-0xAC00)%28, ㄹ받침이면 '로')을 만들어 '으로/로'·'이/가'
2. **README 최신화(꼭, 채점자가 봄)** ① 2장 외부 연동·7장 데이터 출처: 레시피는 식약처 COOKRCP01이 아니라 농촌진흥청 이달의 식재료 — `data/README.md` 출처 목록 기준으로(산지: 지리적표시·주산지·산림청·제주) ② 3·4장 DB: 순서 `schema → dev-users → seed-data → (dev-challenges)`, `dev-seed.sql`은 검산용 ③ `docker-compose.yml` initdb가 `01-schema, 02-dev-seed`라 실제 데이터 없이 뜸 → dev-users·seed-data·dev-challenges로 바꾸고 이미지 mysql 8.4 맞추기 ④ 5장 AI 문구는 AI 확정 뒤
3. **탈퇴 정리(권장)** `MemberService.withdraw`·`mappers/member/MemberMapper.xml` withdraw가 status만 바꿔 `user_allergens`(건강 민감정보)·개인 레시피가 남음 → 탈퇴 때 user_allergens 삭제·allergy_configured=false, 개인 레시피 삭제(FK 확인). 챌린지 참여자 수(`mappers/challenge/ChallengeMapper.xml` 18행 COUNT)는 탈퇴 회원 포함 → 팔로워 수처럼 ACTIVE만. 계약서 1장 DELETE /users/me·변경점, 서비스 테스트 추가
4. **상세 탭 제목(권장)** 지금 '게시글 | 제철 한 상' 고정 → 상세 6개(재료·레시피·내 레시피·챌린지·글·프로필)가 불러온 뒤 `document.title = 이름 | 제철 한 상` (공통 함수로)
5. **시연 준비(12/24 전)** 시연 데이터(예시 챌린지는 12/24에 진행 중 1개·예정 0개, [예시]), 로그인 1분(Access는 `APP_JWT_ACCESS_TTL_MINUTES=1`, Refresh는 분 단위 설정 새로 필요), **작성 중 만료 시 내용 보존**: 지금은 재발급 실패 → `main.js` setAuthFailureHandler가 로그인 화면으로 → 폼 나가기 확인 → 내용 잃음. 글·레시피 폼 내용을 sessionStorage에 두었다가 다시 로그인 후 복원
6. (작음) 닉네임: PATCH 공백만이면 200으로 무시, 앞뒤 공백이 최소 2자에 포함(" 가 "→"가") → 서비스에서 strip 후 2~15자 검사, 공백만 400 (`MemberService` 49·75행 근처)
7. (작음) 이미지 주소에 `javascript:` 등 허용 → `RecipeForm`·`ChallengeCreateRequest` imageUrl을 http(s)만(@Pattern). 알레르기 id 중복이면 '지원하지 않는 항목' 문구 → 중복은 합치고 null만 400 (`MemberService.validAllergenIds`). `utils/redirect.js` safeRedirect에 역슬래시(`/\`)도 거부
8. (선택) 로그인 시도 횟수 제한 없음
끝나면: 노션 '전체 점검(배포·AI 제외)' 항목 갱신, `.local/pending-commits.md`에 새 항목, 이 절 정리

## 구현하며 정한 것 (계약서에 반영됨, 이어서 작업할 때 참고)
- 알레르기 판정(ALL-01, `recipe/service/AllergyJudge`): 재료 줄 전체 확인 → 내 알레르기와 연결된 재료 CONTAINS, 아니면 재료 미연결 줄·UNREVIEWED 재료가 있으면 NEEDS_CHECK, 아니면 NO_MATCH. 목록은 CONTAINS·NEEDS_CHECK 제외, 상세는 이유 표시. 알레르기 미설정 회원은 필터 없음. 판정은 일반적인 시판 제품 기준이라 상세·목록에 '제품마다 다를 수 있으니 표시사항 확인' 안내를 붙임
- 보유 재료 추천(REC-01, `RecipeRanker`): 필수 재료 중 없는 것 수(표시명 기준 중복 제거) 오름차순(기본 재료 물·얼음·소금·후추·식용유는 세지 않음, 2026-11-19), 재료 매핑이 불완전한 레시피는 뒤로. 보유 재료는 브라우저 localStorage(최대 50개)
- 내 레시피북: 공개 레시피를 복사(INSERT…SELECT)하거나 직접 작성. 재료 ID 없이 이름만 오면 표준명·별칭과 공백 뺀 정확 일치로 연결. 남의 개인 레시피는 403 대신 404
- 챌린지: 상태는 한국 날짜로 계산(시작·종료일 당일 ONGOING). 달성도 = 참여 이후·기간 내 연결 후기의 서로 다른 날짜 수(조회 시 계산). 참여는 ONGOING일 때만
- 커뮤니티: challengeId가 있으면 category REVIEW 강제, 없는 챌린지 400 → 진행 중 아님 409 → 미참여 409 순서로 검사. 수정은 작성자만, 삭제는 작성자+운영자. 게시글 목록에 `authorId` 필터
- 팔로우: 자기 자신 400, 없는·탈퇴 회원 404, 중복 팔로우·언팔로우는 204. 수·목록은 탈퇴하지 않은 회원만, 탈퇴 회원 프로필은 "탈퇴 회원"으로 200
- 디자인(2026-11-19): '한지 위 밥상' 톤. 색·모양·글꼴은 `frontend/src/assets/main.css` 변수(--accent 솔잎 녹색, --point 감 주황, --font-serif 고운바탕 제목, Pretendard 본문)만 쓴다. 사진 자리는 `<CoverImage :src :name|:mark :tone>`(사진 없거나 실패하면 첫 글자 표지, 새 `<img>`도 이걸로). 헤더에 backdrop-filter(흐림)를 쓰면 카카오맵 위에서 렌더링이 멈춰 쓰지 않음
- 공통 타입 `MemberSummary`(member/dto), `PostSummary`(community/dto)는 여러 기능에서 같이 씀
- 목록 페이징(2026-11-24): 서버 page 1~10000·size 1~50(`@Min`·`@Max`, 새 목록 API도 같게). 화면은 `utils/paging.js`의 `pageFromQuery`로 ?page=를 읽고, 응답이 비었는데 totalCount가 있으면 `overflowLastPage`·`replacePage`로 마지막 페이지로 바꾼다. '더 보기' 방식(댓글·팔로워·인증 후기)은 해당 없음
- 불러오기 실패(2026-11-24): 화면 데이터를 못 불러오면 `<LoadError :message :retry @retry="load(...)">`(새 화면도 이걸로). 404·403처럼 다시 해도 같은 경우는 `:retry="false"`, 서버 꺼짐 여부는 `api/http.js`의 `isServerUnavailable`
- 좁은 화면(글·폼, max-width 760px 이하)은 `margin-inline: auto`로 가운데. 휴대폰 헤더 주 메뉴는 넷까지(더 늘리면 첫 줄이나 다른 곳에)
- 긴 글자(2026-11-24): 전역은 `word-break: keep-all` + `overflow-wrap: break-word`. flex/grid 안에 사용자가 쓴 글(제목·이름)을 넣으면 그 칸에 `min-width: 0`이나 `minmax(0, …)`, 필요하면 `overflow-wrap: anywhere`를 준다(아니면 칸째 밀려 가로 스크롤이 생김)

## 데스크톱 이전 (2026-11-19 노트북 → 데스크톱)
- 코드는 GitLab에 올라가 있다 → 데스크톱에서 `git clone https://lab.ssafy.com/s16g15b99/08/final_pjt.git C:\ssafy\pjt`(같은 경로 권장)
- git에 없는 파일도 함께 옮긴다: `.env`(비밀값 — 메신저·노션에 붙여 넣지 말 것), `.local/mysql-init.sql`, `data/raw/`(시드 재생성 때만 필요)
  - 노트북에서 세 가지를 경로째 묶어 둔 `.local/jecheol-local-files.zip`을 USB 등으로 옮겨 clone한 폴더(`C:\ssafy\pjt`)에 압축 해제
- DB 생성(root, mysql.exe): `.local/mysql-init.sql`(앱 계정 jecheol 생성) → `db/schema.sql` → `db/dev-users.sql` → `db/seed-data.sql` → `db/dev-challenges.sql`
  - `mysql-init.sql` 첫 줄이 root 비밀번호를 `.env`의 `MYSQL_ROOT_PASSWORD`로 바꾼다. 설치 때부터 그 값으로 정해 두면 편함
  - 한글 깨짐 방지: `--default-character-set=utf8mb4`를 붙여 실행. `schema.sql`은 `DROP DATABASE`부터 하므로 다시 돌리면 데이터가 지워짐
- 데스크톱 준비: JDK 17, Node, STS, MySQL 8.4 설치 → DB 생성(바로 위 순서) → STS Import(Existing Maven Project) → 서버 실행·JUnit 51개 통과 확인 → `npm install` → `npm run dev` → admin/member1/member2 로그인 확인
- 노트북 DB에는 확인용 데이터를 남기지 않았으므로(게시글·팔로우·챌린지 참여 0건, 예시 챌린지 3개만) 스크립트로 새로 만들면 같은 상태
- 노트북의 Claude 메모리(~/.claude)는 따라오지 않는다. 필요한 내용은 이 파일과 노션 할 일 DB('데스크톱 환경 이전 (인수인계)' 항목)에 있음
