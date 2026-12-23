# ares-0410 (유예린) 수치 기록

실제로 잰 수치와 변경 전후 개선 값을 한 줄씩 모아 두는 개인 파일이다. 발표·README를 만들 때 이 표를 취합한다. 기준과 금지 사항은 [팀 핸드북 metrics 절](../TEAM_HANDBOOK.md#metrics-수치개선-기록)을 따른다.

> 이 표의 14행은 유예린이 2026-12-07에 출처 기록과 맞춰 확인했다.

| 날짜 | 지표 | 변경 전 | 변경 후(또는 측정값) | 조건 | 측정 방법/명령 | 구분(사전/공식) | 근거 |
|---|---|---|---|---|---|---|---|
| 2026-12-02 | NF1302 화면 가로 넘침 | - | 0건 (360px·1280px, 21개 화면, 42회) | mock 모드 1차 점검. 최종 측정은 개발 마감 뒤 실제 백엔드로 다시 할 예정 | 화면마다 360px·1280px 폭 iframe에 띄워 자동으로 셈 | 사전 | [변경 기록](changes/2026-12-02-NF1302-화면폭-키보드-점검.md) |
| 2026-12-02 | NF1302 접근성: 이름 없는 버튼·링크·입력, 양수 tabindex | - | 각각 0건 | 위와 같음 | 위와 같음 | 사전 | [변경 기록](changes/2026-12-02-NF1302-화면폭-키보드-점검.md) |
| 2026-12-03 | 프론트 node 테스트(연속 기록 배지) | - | 24건 통과 (새 challenge-streak 19건 포함) | frontend | `node --test tests/*.test.mjs` | 공식 | [변경 기록](changes/2026-12-03-연속-기록-배지-A.md) |
| 2026-12-03 | 프론트 node 테스트(전후 비교 타임라인) | 24건 | 41개 통과 (새 17개) | frontend. 변경 전은 연속 기록 배지 PR 시점 값이라 같은 브랜치 직전 값은 아님 | `node --test tests/*.test.mjs` | 공식 | [변경 기록](changes/2026-12-03-전후-비교-타임라인-A.md) |
| 2026-12-04 | 백엔드 전체 테스트(JL16a GitHub 링크) | - | 659건 실행, 실패 0·오류 0, 건너뜀 2 (이 변경의 테스트 37건) | H2 | `./gradlew cleanTest test` | 공식 | [변경 기록](changes/2026-12-04-JL16a-GitHub-링크.md) |
| 2026-12-04 | 프론트 node 테스트(JL16a) | - | 188건 통과, 실패 0 (이 변경 37건) | frontend | `node --test tests/*.test.mjs` | 공식 | [변경 기록](changes/2026-12-04-JL16a-GitHub-링크.md) |
| 2026-12-04 | 테스트가 가드를 지키는지(mutation, JL16a 백엔드) | - | 가드를 일부러 부순 10개 중 10개를 테스트가 잡음 | `domain/github` 테스트 37건, 변형 뒤 `git checkout`으로 되돌림 | 가드를 부수고 테스트 실행 | 공식 | [변경 기록](changes/2026-12-04-JL16a-GitHub-링크.md) |
| 2026-12-04 | 백엔드 전체 테스트(알림 이벤트 연결) | - | 689건 중 통과 687·건너뜀 2·실패 0 (새 테스트 24건) | H2, 실제 MySQL은 확인 안 함 | `backend/gradlew test` | 공식 | [변경 기록](changes/2026-12-04-알림-이벤트-연결.md) |
| 2026-12-05 | 백엔드 전체 테스트(JL15 멘토 공유) | - | 556건 통과, 실패·오류 0, 건너뜀 2 (새 백엔드 테스트 59건: ShareApiTest 38·ShareLockOrderTest 13·ShareConcurrencyTest 4·ShareTokensTest 4) | H2. 교차 권한 SecurityCrossTest 223건 통과. 프론트 node 테스트 134건 통과 | `./gradlew test` | 공식 | [변경 기록](changes/2026-12-05-JL15-멘토-공유.md) (PR #212) |
| 2026-12-05 | 백엔드 전체 테스트(application·user_schedule 테이블) | - | 628건 실행, 실패 0·오류 0, 건너뜀 2 | H2 | `./gradlew cleanTest test` | 공식 | [변경 기록](changes/2026-12-05-application-user-schedule-테이블.md) |
| 2026-12-05 | 백엔드 전체 테스트(JL19 지원 상태) | - | 779건, 실패 0, 건너뜀 2 | H2. SecurityCrossTest 233건, 프론트 node 테스트 270건 통과 | `./gradlew test` | 공식 | [변경 기록](changes/2026-12-05-JL19-지원-상태.md) (PR #233) |
| 2026-12-05 | 교차 권한 테스트 SecurityCrossTest 건수 | 233건 (JL19) → 245건 (JL20) | 254건 통과 (JL16b, 9건 추가) | 새 기능 행을 추가할 때마다 늘어남. 각 PR 시점 값 | `./gradlew test` | 공식 | [JL20](changes/2026-12-05-JL20-내-일정.md) (PR #235) · [JL16b](changes/2026-12-05-JL16b-GitHub-연결.md) (PR #241) |
| 2026-12-05 | 백엔드 전체 테스트(JL20 내 일정) | - | 896건, 실패 0, 건너뜀 2 | H2. 프론트 node 테스트 332건 통과 | `./gradlew test` | 공식 | [변경 기록](changes/2026-12-05-JL20-내-일정.md) (PR #235) |
| 2026-12-05 | 백엔드 전체 테스트(JL16b GitHub 연결) | - | 974건, 실패 0, 건너뜀 2 | H2. 프론트 node 테스트 374건 통과 | `./gradlew test` | 공식 | [변경 기록](changes/2026-12-05-JL16b-GitHub-연결.md) (PR #241) |
| 2026-12-08 | 백엔드 시작 시간(새 환경) | - | 6.2초 (1회 측정) | 새로 clone 한 폴더, 시드 넣은 MySQL 8.4 컨테이너, Windows 11 · JDK 25, Gradle 빌드·의존성 받기 시간은 제외, 키는 채워진 `.env` | `./gradlew bootRun` 로그의 `Started JobslabApplication in … seconds` | 사전 | [변경 기록](changes/2026-12-08-README-새-환경-실행-확인.md) |
| 2026-12-08 | docker compose 시드 적재 결과 | - | `jobslab` 테이블 43개, `job_posting` 40건 | 새 볼륨에 `docker compose up -d` 후 healthy 상태 | `docker exec`로 `mysql` 에서 `count(*)` 조회 | 사전 | [변경 기록](changes/2026-12-08-README-새-환경-실행-확인.md) |
| 2026-12-08 | 프론트 제출 전 검사(새 환경) | - | `oxlint`·`eslint`·`npm run build` 모두 종료 코드 0 | 새 clone, `npm ci`, Node 24.18 · npm 11.16 | `npx oxlint .` · `npx eslint .` · `npm run build` | 사전 | [변경 기록](changes/2026-12-08-README-새-환경-실행-확인.md) |
| 2026-12-08 | NF1302 화면 가로 넘침 | - | 0건 (360px·1280px, 24개 화면, 48회) | mock 모드(커밋 4be0c0e), 사전 측정. 공식 측정은 12/15~17 실제 서버에서 다시 함 | Chrome 자동화로 화면마다 `scrollWidth <= clientWidth` 확인 | 사전 | [변경 기록](changes/2026-12-08-WT-03-NF1302-사전-측정.md) |
| 2026-12-08 | NF1302 360px에서 화면이 깨진 곳(글자가 한 글자씩 나뉨·입력칸 26px) | - | 4곳 (경험 작성·수정, 실험 제안, 실험 목록) | mock 모드(커밋 4be0c0e), 사전 측정. 공식 측정은 12/15~17 실제 서버에서 다시 함 | 요소 너비 측정과 캡처 확인 | 사전 | [변경 기록](changes/2026-12-08-WT-03-NF1302-사전-측정.md) |
| 2026-12-08 | NF1302 키보드: 포커스가 하단 탭바에 가려지는 화면 | - | 360px 10/19화면, 1280px 0/19화면 | mock 모드(커밋 4be0c0e), 사전 측정. 공식 측정은 12/15~17 실제 서버에서 다시 함 | Tab 이동 중 포커스 요소 가운데 지점의 맨 위 요소 확인 | 사전 | [변경 기록](changes/2026-12-08-WT-03-NF1302-사전-측정.md) |
| 2026-12-08 | NF1302 4분면 표 키보드 접근 | - | `표` 버튼 Tab 도달·Enter 열림, 행 버튼 Space로 근거 패널 열림 (360px·1280px) | mock 모드(커밋 4be0c0e), 사전 측정. 공식 측정은 12/15~17 실제 서버에서 다시 함 | Tab·Enter·Space 직접 입력 | 사전 | [변경 기록](changes/2026-12-08-WT-03-NF1302-사전-측정.md) |
| 2026-12-08 | 키보드만으로 경험 1건+체크인 | - | 경험 Tab 14번 + 체크인 7번 키로 완료 (360px·1280px). 시간은 안 쟀다 | mock 모드(커밋 4be0c0e), 사전 측정. 공식 측정은 12/15~17 실제 서버에서 다시 함 (NF1301 공식 시간 측정과 다름) | Tab·Space·Enter로 저장까지 | 사전 | [변경 기록](changes/2026-12-08-WT-03-NF1302-사전-측정.md) |
| 2026-12-08 | NF1302 360px 글자가 한 글자씩 나뉘던 실험 제안·실험 목록 | 기준 칸 26px · 카드 제목 27px (카드 높이 980px) | 기준 칸 262px · 카드 제목 250px (카드 높이 328px). 1280px은 변경 전후 화면이 픽셀 단위로 같음 | mock 모드, 360px·1280px, 높이 800, 사전 측정. 공식 측정은 12/15~17 실제 서버에서 다시 함 | Playwright로 요소 너비·높이 측정, 캡처 픽셀 비교 | 사전 | [변경 기록](changes/2026-12-08-360px-실험-화면-줄바꿈.md) |
| 2026-12-21 | 테스트 수(화면 개선 피드백, PR #753) | - | 백엔드 1431 · 프론트 단위 1199 · e2e 94 통과(모바일 프로젝트 20 건너뜀), 실패 0 | 브랜치에 그날 master 를 합친 상태. 백엔드는 H2, e2e 는 mock 모드·Chrome | `./gradlew test` · `npm test` · `PW_CHANNEL=chrome npx playwright test` | 공식 | [변경 기록](changes/2026-12-21-WT-07-화면-개선-피드백-반영.md) |
| 2026-12-21 | 테스트 수(댓글 답글·신고, PR #754) | - | 백엔드 1441 · 프론트 단위 1207 · e2e 103 통과, 실패 0 | 위와 같음 | 위와 같음 | 공식 | [변경 기록](changes/2026-12-21-WT-07-댓글-답글-신고.md) |
| 2026-12-21 | 테스트 수(구글 로그인, PR #755) | - | 백엔드 1441 · 프론트 단위 1202 · e2e 106 통과(모바일 프로젝트 20 건너뜀), 실패 0 | 위와 같음. 구글은 테스트용 가짜 서버 | 위와 같음 | 공식 | [변경 기록](changes/2026-12-21-WT-07-구글-로그인.md) |
| 2026-12-22 | 테스트 수(공통 날짜 선택 창) | - | 프론트 단위 1415 · e2e 216 통과(36 건너뜀), 실패 0 | master f124b6f6 위 작업 브랜치, mock, Chrome | `npm test` · `PW_CHANNEL=chrome npm run test:e2e` | 사전 | [변경 기록](changes/2026-12-22-WT-07-공통-날짜-선택-창.md) |
| 2026-12-22 | 테스트 수(이메일 가입·비밀번호 찾기) | - | 백엔드 1574(실패 0, 건너뜀 2) · 프론트 단위 1407 · e2e 210 통과(36 건너뜀), 실패 0 | f124b6f6 위 작업 트리(커밋 전). 백엔드는 H2, e2e 는 mock 모드·Chrome | `./gradlew test` · `npm test` · `PW_CHANNEL=chrome npm run test:e2e` | 공식 | [결정 기록](decisions/2026-12-22-WT-07-이메일-가입과-비밀번호-찾기.md) |
| 2026-12-22 | 테스트 수(GitHub 연결 중복 안내) | - | 프론트 단위 1369 통과 · 새 e2e 1개를 세 폭에서 3 통과, 실패 0 | mock 모드·Chrome. e2e 는 새 파일만 실행 | `node --test tests/*.test.mjs` · `PW_CHANNEL=chrome npx playwright test e2e/github-connection.spec.ts` | 공식 | [변경 기록](changes/2026-12-22-WT-07-GitHub-연결-중복-안내.md) |
| 2026-12-22 | 테스트 수(휴대폰 화면 테스트) | - | 프론트 단위 1467 · e2e 377 통과(10 건너뜀), 실패 0 | master 2abc94ae 위 작업 트리. mock 모드·Chrome | `npm test` · `PW_CHANNEL=chrome npx playwright test` | 공식 | [변경 기록](changes/2026-12-22-WT-07-휴대폰-화면-테스트와-알림-겹침.md) |
| 2026-12-22 | 화면 테스트 23개 실행 시간 | 43.8초 (동시 3개) | 27.9초 (동시 6개, 홈에서만 도움말 대기) | desktop `screens.spec.ts`, 스레드 16개 PC, mock 모드·Chrome, 각 1회 | `PW_CHANNEL=chrome npx playwright test screens --project=desktop` | 사전 | [변경 기록](changes/2026-12-22-WT-07-화면-테스트-속도와-기록-충돌.md) |
| 2026-12-22 | 테스트 수(실시간 공고 지원 현황) | - | 백엔드 1735(실패 0, 건너뜀 2) · 프론트 단위 1501 · 관련 e2e 280 통과(8 건너뜀), 실패 0 | master 4264f72d 를 합친 작업 브랜치. 백엔드 H2, e2e 는 mock 모드·Chrome | `./gradlew test` · `node --test tests/*.test.mjs` · `npx playwright test <관련 파일>` | 사전 | [변경 기록](changes/2026-12-22-WT-07-실시간-공고-지원-현황.md) |
| 2026-12-23 | 테스트 수(실시간 공고 지원 현황, 실제 MySQL) | - | 지원·관심 저장·홈·일정 248 중 245 통과, 실패 3(H2 전용 함수를 쓰는 테스트) | MySQL 8.4.13 임시 컨테이너, 운영과 같은 문자셋·시간대 | `./gradlew test --tests <패키지>`, 데이터소스를 MySQL 로 지정 | 사전 | [변경 기록](changes/2026-12-22-WT-07-실시간-공고-지원-현황.md) |
| 2026-12-23 | 테스트 수(날짜 연도 목록·고정 핀) | - | 프론트 단위 1541 통과, 실패 0 · e2e 1280px 20 통과 | 단위는 65dc1f85, e2e 는 81e55e10. mock 모드·Chrome | `node --test tests/*.test.mjs` · `PW_CHANNEL=chrome npx playwright test <스펙> --project=desktop` | 사전 | [변경 기록](changes/2026-12-23-WT-07-날짜-연도-목록과-고정-핀.md) |
| 2026-12-23 | 목록 한 쪽(50건)의 SQL 수 | 경험 152 · 체크아웃 52 (코드로 계산) | 경험 4 · 체크아웃 2 | H2, 경험 50건·건마다 역량 1개와 체크아웃 1개 | `./gradlew test --tests '*ListQueryCountTest'` (JdbcTemplate 실행 로그로 셈) | 공식 | [변경 기록](changes/2026-12-23-WT-07-코드-리뷰-후속.md) |
