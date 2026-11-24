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

## 진행 상황 (2026-11-24)
- 완료: 공공데이터 수집·적재(재료 372, 레시피 617, 산지 43종 105행 — 2026-11-24 임산물 지리적표시·제주 감귤 추가, 알레르기 19), 제철 지도(카카오맵 핀·지역 선택), 로그인·회원가입(JWT, 내 정보·알레르기 설정·탈퇴), 재료 상세·자동완성(MAP-03), 레시피 목록·상세·보유 재료 추천·알레르기 판정(REC-01·ALL-01), 내 레시피북(복사·작성·수정·삭제), 챌린지(목록·상세·운영자 등록/삭제·참여·달성도·인증 후기 목록), 커뮤니티(게시판 자유/후기·글쓰기·수정·삭제·댓글, 챌린지 인증 후기 쓰기), 팔로우·공개 프로필(/members/:id, 팔로워·팔로잉 목록)
- 테스트: 2026-11-19 전체 51개 통과(기본 재료 제외 테스트 추가)(JwtProvider·UserControllerSecurity·SeasonController·SeasonAssembler·AllergyJudge·RecipeRanker·ChallengeStatus + PostService 10·CommentService 4·FollowService 8). 커뮤니티·팔로우는 서비스 단위 테스트(Mockito로 매퍼 대체)
- 브라우저 점검(2026-11-19, member1): 지도·재료 상세·레시피 목록/추천/상세·레시피북 담기/수정/삭제·챌린지 탭/참여/달성도·인증 후기·댓글·게시판·프로필/팔로우·내 정보 정상. Access 만료 후 자동 재발급도 확인(TTL 1분 임시 서버로 SPA 이동·새로고침 둘 다 401→refresh→재시도 성공). 점검 데이터는 지움
- 점검에서 나온 문제(2026-11-19 수정): ① 공공데이터 이미지 주소(nics.go.kr bsFileDownload.do)가 그쪽 404 페이지를 돌려줌 → `utils/image.js`(hasImage·markBroken)로 실패한 사진은 '사진 없음'과 같게 표시. 새 `<img>`도 이 방식으로 ② 원문 괄호·구분자 오타로 잘못 쪼개진 재료 줄(레시피 3·6·11·194·411·557번) → `parse_foodmonth.py`의 TYPO_FIXES·close_parens로 보정, 시드 재생성. 노트북 DB는 6개 레시피 재료 줄만 갈아 끼움
- 화면 디자인 개편(2026-11-19, 커밋 5f451eb): '한지 위 밥상' 톤으로 공통 스타일·로고·헤더·푸터, 지도 화면 상단(계절 이름)·월 선택기, 재료/레시피 상세(첫 글자 표지·재료 카드·번호 조리 순서·팁 상자). 휴대폰 폭(390px)에서 헤더 2줄 정리, 레시피 검색·내 정보 가로 넘침 수정. 전 화면 데스크톱·휴대폰 폭 확인. 세부 디자인은 나중에 다시 손보기로 함
- 입력 폼 점검(2026-11-19, 커밋 122162f): ① 오류 안내가 폼 맨 위라 아래 저장 버튼을 눌러도 반응 없어 보임 → `utils/revealErrors.js`(useRevealErrors: 오류 상자로 스크롤, focusFirstInvalid: 회원가입 첫 잘못된 칸으로 이동). 새 폼도 이 방식으로 ② 챌린지 등록 재료 자동완성 목록이 Esc·다른 곳 클릭에도 안 닫혀 아래 버튼 클릭이 재료 선택으로 먹힘 → 닫히게 수정 ③ 레시피 작성 단계 번호 안 보임·소제목 테두리 걸침 ④ 휴대폰 폭 폼 카드 넘침 → `form.css`의 `.form-card`·`.field`에 `grid-template-columns: minmax(0, 1fr)`
- 세부 정리(2026-11-24): 브라우저 탭 제목을 화면별로(`router/index.js` afterEach가 `meta.title | 제철 한 상`으로 설정, 새 라우트에도 `meta.title`을 붙일 것), 쓰지 않는 `views/PlaceholderView.vue` 삭제
- 커밋: 2026-11-19 작업까지 `28f2710`으로 push됨. 2026-11-24 작업(오류 화면 수정·탭 제목, 작업 안내)은 사용자 요청으로 Claude가 로컬 커밋(push 안 함). 그 뒤 커밋할 내용은 `.local/pending-commits.md`에 위에서부터 순서대로 정리(`docs/mvp.md`는 AI 설계 확정 전까지 커밋 보류)
- 다음 할 일: ⓪ 배포 준비(운영 설정 파일·프론트 서빙 방식·운영 DB 생성 순서·배포 체크리스트, 11/27 첫 배포 전) ① AI 레시피 검색(계약 6장, 모델·키 미정 — 사용자가 정해야 진행) ② 디자인 세부 수정(사용자 의견 받아서)
- 검토할 것: 알레르기 '확인 필요'는 재료 미연결 줄 때문 — 2026-11-19 별칭 정리로 미연결 366줄 → 11줄(섞인 재료·제품마다 다른 것만 일부러 남김), 알레르기 1개 설정 시 '확인 필요' 레시피 200여 개 → 3~11개
- 빈 화면·오류 화면 점검(2026-11-24): 고침 — 서버 꺼짐 문구(`api/http.js` 빈 5xx·응답 없음 → "서버에 연결할 수 없습니다…"), 서버 꺼짐을 로그아웃으로 보지 않음(`stores/auth.js`: 401 등만 확정, 꺼졌으면 `restored=false`로 두고 화면 이동 때 뒤에서 재확인, 라우터는 모를 때 로그인 화면으로 안 보냄), 지도 실패를 '재료 없음'으로 안내하던 것, 라우트 id는 `:id(\\d+)`(새 상세 라우트도 이렇게), 없는 회원 링크. 남음 — 작성 중 로그인 만료 시 내용 잃음(발표 1분 설정 방식 정한 뒤, 12/24 전), 공통 [다시 시도] 버튼(디자인 수정 때). 노션 '빈 화면·오류 화면 점검'. 배포 때 카카오 콘솔에 배포 도메인 등록 필요(127.0.0.1에서도 지도 안 뜸)
- 미결정: 팀원1·2 배정, 배포 환경. 첫 배포(원래 11/27)는 늦춰도 된다고 결정(2026-11-24) — 겨울 산지 데이터 보강을 먼저 함
- 산지 데이터 보강(2026-11-24): 1월 지도 핀 0개(1월 재료에 산지 데이터 없음)였던 문제. `data/curation/ingredient_regions.csv`에 산림청 임산물 지리적표시 25행(곶감·밤·대추·건대추·잣·표고·더덕·고사리·곤드레·죽순, URL은 forest.go.kr 품목별 등록 글, 글마다 대상지역·등록일 확인. 개별 글이 없는 밀양대추·완주곶감은 등록 현황('26.7) 글)과 제주 감귤 생산현황 4행(귤·한라봉 제주시·서귀포시, 2023년산) 추가 → 시드 재생성, 노트북 DB는 `ingredient_regions`만 교체. 핀 1월 0→8, 12월 2→7, 2월 3→7. 등록 현황 PDF('26.7)로 취소 6품목(악양대봉감·무주머루·인제곰취·횡성참숯·장수오미자·무주오미자) 확인 — 넣은 품목과 겹치지 않음. 제주고사리(제60호)·제주표고버섯(제63호)은 제주시/서귀포시 중 대상지역 미확인이라 뺌
- 발표 시연 설정(2026-11-24 결정, **아직 적용 안 함**): 시연 시간이 짧아 로그인 지속시간을 1분으로 줄여서 시연. 지금 값은 Access 30분(`app.jwt.access-ttl-minutes`)·Refresh 7일(`app.jwt.refresh-ttl-days`), 재발급 때 둘 다 새로 발급(마지막 사용부터 7일 유지). Access 1분은 설정만 바꾸면 됨(환경변수 `APP_JWT_ACCESS_TTL_MINUTES=1`도 가능). Refresh는 일 단위 설정이라 1분으로 하려면 분 단위 설정을 새로 만들어야 함

## 구현하며 정한 것 (계약서에 반영됨, 이어서 작업할 때 참고)
- 알레르기 판정(ALL-01, `recipe/service/AllergyJudge`): 재료 줄 전체 확인 → 내 알레르기와 연결된 재료 CONTAINS, 아니면 재료 미연결 줄·UNREVIEWED 재료가 있으면 NEEDS_CHECK, 아니면 NO_MATCH. 목록은 CONTAINS·NEEDS_CHECK 제외, 상세는 이유 표시. 알레르기 미설정 회원은 필터 없음. 판정은 일반적인 시판 제품 기준이라 상세·목록에 '제품마다 다를 수 있으니 표시사항 확인' 안내를 붙임
- 보유 재료 추천(REC-01, `RecipeRanker`): 필수 재료 중 없는 것 수(표시명 기준 중복 제거) 오름차순(기본 재료 물·얼음·소금·후추·식용유는 세지 않음, 2026-11-19), 재료 매핑이 불완전한 레시피는 뒤로. 보유 재료는 브라우저 localStorage(최대 50개)
- 내 레시피북: 공개 레시피를 복사(INSERT…SELECT)하거나 직접 작성. 재료 ID 없이 이름만 오면 표준명·별칭과 공백 뺀 정확 일치로 연결. 남의 개인 레시피는 403 대신 404
- 챌린지: 상태는 한국 날짜로 계산(시작·종료일 당일 ONGOING). 달성도 = 참여 이후·기간 내 연결 후기의 서로 다른 날짜 수(조회 시 계산). 참여는 ONGOING일 때만
- 커뮤니티: challengeId가 있으면 category REVIEW 강제, 없는 챌린지 400 → 진행 중 아님 409 → 미참여 409 순서로 검사. 수정은 작성자만, 삭제는 작성자+운영자. 게시글 목록에 `authorId` 필터
- 팔로우: 자기 자신 400, 없는·탈퇴 회원 404, 중복 팔로우·언팔로우는 204. 수·목록은 탈퇴하지 않은 회원만, 탈퇴 회원 프로필은 "탈퇴 회원"으로 200
- 디자인(2026-11-19): '한지 위 밥상' 톤. 색·모양·글꼴은 `frontend/src/assets/main.css` 변수(--accent 솔잎 녹색, --point 감 주황, --font-serif 고운바탕 제목, Pretendard 본문)만 쓴다. 사진 없는 상세 표지는 `.cover-mark`(이름 첫 글자). 헤더에 backdrop-filter(흐림)를 쓰면 카카오맵 위에서 렌더링이 멈춰 쓰지 않음
- 공통 타입 `MemberSummary`(member/dto), `PostSummary`(community/dto)는 여러 기능에서 같이 씀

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
