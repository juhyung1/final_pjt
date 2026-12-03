# 직무실험실 README 초안

> 기준: 명세서 요약 v1.3 · 과제 README (최종 보고서 항목) · 통합명세서 v1.2 12절 · 작성 2026-11-30 · 상태: 초안 (12/01 결정 반영, 12/02 회의에서 확인)

> 담당: 유예린 (취합)

이 문서는 최종 보고서 README의 뼈대다. 제출 때 레포 루트의 `README.md`로 옮기고 `(작성 예정)`을 채운다.

---

## 1. 프로젝트 개요

| 항목 | 내용 |
|---|---|
| 프로젝트명 | 직무실험실 |
| 한 줄 소개 | 경험을 기록하고, 작게 실험해 보며, 나에게 맞는 직무의 근거를 쌓는 서비스 |
| 서비스 대상 | 개발·IT를 배우고 있지만, 직무가 다양해 나에게 맞는 길을 아직 찾지 못한 사람 |
| 1차 검증 대상 | SSAFY 교육생 (사용자 조사는 이번 범위에서 제외) |
| 직무 범위 | 백엔드, 프론트엔드, 데이터 엔지니어링, QA (MVP 4종) |
| 팀 | 임주형 · 유예린 · 이인지 |
| 개발 기간 | (작성 예정) \~ 2026-12-20 |
| 발표 | 2026-12-24 |

**핵심 흐름:** 경험 기록 → 1분 체크인 → 2축 분석(4분면) → AI 브리핑 → AI 실험 제안 → 수행·회고 → 재분석·전후 비교

- **2축:** 경험 근거 점수(해본 정도) / 다시 하고 싶은 정도
- **직무 실험:** 수업 과제·실습·프로젝트 안에서 그 직무의 작업을 작게(40분\~몇 시간) 해 보는 것
- **차별점:** 추천으로 끝내지 않고, 실험으로 근거가 쌓여 판단이 바뀌는 과정을 보여 준다.
- **원본 과제와의 관계:** 식단 기능(F1301\~F1305)은 경험 기록 CRUD·2축 분석으로 대체했다. 강사 확인 완료(11/30).

### 문제 정의 (작성 예정)

(작성 예정: 팀이 직접 겪은 문제를 한두 문단으로 쓴다. 조사하지 않은 수치는 쓰지 않는다.)

## 2. 기술 스택

| 구분 | 내용 |
|---|---|
| Back-End | Java 25, Spring Boot 4.2.0, Gradle, MyBatis, Spring Security 세션 + CSRF, springdoc (Swagger) |
| Front-End | Vue 3, Vue Router, Pinia, Axios, HTML·CSS·JavaScript |
| Database | MySQL 8.4 |
| 외부 데이터 | NCS 능력단위, 구인표준직무기술서, 공공기관 채용정보 API, 커리어넷 직업백과 |
| 생성형 AI | SSAFY GMS `gpt-4o-mini`, `AI_API_KEY` 하나. 한도 30,000 크레딧, 예상 사용량 약 3,000 크레딧 ([외부 API·AI 활용 §2](docs/05_외부API_AI활용.md)) |
| 개발 도구 | STS, Visual Studio Code, MySQL Workbench, Git, GitHub (개발), GitLab (최종 제출), Figma (와이어프레임·디자인 기준) |

- 인증은 JWT 대신 Spring Security 세션을 쓴다. 같은 도메인 SPA라 세션과 CSRF로 충분하다. 이유 한 줄은 발표에서 설명한다.

## 3. 아키텍처

```mermaid
flowchart LR
  user["사용자 브라우저"] --> vue["Vue 3 SPA<br/>(Router · Pinia · Axios)"]
  vue -->|"REST API (/api)<br/>세션 쿠키 + CSRF"| boot

  subgraph server["Spring Boot REST API"]
    boot["Controller"] --> svc["Service"] --> mapper["Mapper"]
    svc --> client["client (외부 연동)"]
  end

  mapper --> mybatis["MyBatis"] --> db[("MySQL")]
  client -->|"HTTPS"| pub["공공데이터 API<br/>NCS · 구인표준직무기술서<br/>공공기관 채용정보 · 커리어넷"]
  client -->|"HTTPS"| llm["생성형 AI"]
```

- 외부 API와 생성형 AI는 브라우저가 아니라 서버가 호출한다. 키는 서버에만 둔다.
- AI 작업은 `POST /api/ai-jobs`로 접수(202)하고, 프론트가 2초 간격으로 `GET /api/ai-jobs/{id}`를 조회한다(최대 60초).
- 공공기관 실시간 공고(`GET /api/postings/live`)는 10분 캐시한다.
- API 상세는 API 명세 초안(`직무실험실_API명세_초안_v1.3.md`)과 Swagger UI를 따른다.
- DB 구조는 ERD 초안(`직무실험실_ERD_초안_v1.3.md`)을 따른다.

## 4. 주요 기능

요구사항 전체는 [요구사항 정의서](docs/01_요구사항정의서.md)에 있다.

### 4.1 원본 기능

| ID | 기능 | 우선순위 (원본 → 팀) |
|---|---|---|
| F1301\~F1304 | 경험 기록 작성·조회·수정·삭제 | 필수 → 필수 |
| F1305 | 직무 2축 점수·4분면 분석 | 필수 → 필수 |
| F1306\~F1310 | 회원가입·조회·수정·탈퇴, 세션 로그인·로그아웃 | 필수 → 필수 |
| F1311 | 팔로우·팔로잉 | 추가 → 필수 |
| F1312\~F1313 | 챌린지 관리·참여 | 추가 → 필수 |
| F1314\~F1315 | 게시판(실험 후기·멘토 Q&A·자유), 댓글 | 추가 → 필수 |
| F1316 | AI 직무 분석 브리핑 | 심화 → 필수 |
| F1317 | AI 실험 설계·회고 코칭 | 심화 → 필수 |

### 4.2 고유 기능

| ID | 기능 | 구분 |
|---|---|---|
| JL01 | 1분 체크인 | 필수 |
| JL02 | 직무·역량 사전, 공공데이터 연동 | 필수 |
| JL03 | 공고 검색 (등록 공고 + 실시간 공공기관 공고) | 필수 |
| JL04 | 관심 공고 스크랩 | 필수 |
| JL05 | AI 공고 추출·검수 | 필수 |
| JL06 | 공고 대비 경험 공백 분석 | 필수 |
| JL07 | 4분면·근거 상세 | 필수 |
| JL08 | 실험 계획 | 필수 |
| JL09 | 수행·회고·재분석 | 필수 |
| JL10 | 전후 비교 (축소판) | 필수 (확장은 여유 시) |
| JL12 | 개인화된 홈 | 필수 |
| JL18 | 운영자 공고 관리 | 필수 |
| JL11, JL13\~JL17 | 팀 피드백, 배지, 익명 후기, 멘토 공유, GitHub 연결, 역할 희망 카드 | 여유 시 (구현 여부 작성 예정) |

### 4.3 화면 (작성 예정)

(작성 예정: 핵심 화면 캡처와 설명. 화면 ID는 화면 목록 초안 v1.3 기준.)

## 5. 실행 방법

> 2026-12-02 기준으로 팀원 노트북(Windows)에서 쓰는 방법이다. 개발 마감(12/20) 뒤 처음부터 다시 따라 해 보고 확정한다.

### 5.1 사전 준비

| 항목 | 버전 |
|---|---|
| JDK | 25 |
| `Node.js` | 22.18 이상 또는 24.12 이상 (`frontend/package.json` engines) |
| Docker Desktop | MySQL 8.4 를 docker compose 로 띄울 때 |
| MySQL | 8.4 |

### 5.2 환경 변수

- 가장 먼저 루트의 `.env.example`을 복사해 같은 폴더에 `.env`를 만든다. (Git Bash·macOS `cp .env.example .env`, 명령 프롬프트 `copy .env.example .env`, PowerShell `Copy-Item .env.example .env`). DB·Back-End 단계는 모두 이 파일을 쓴다.
- 키와 비밀번호는 코드와 문서에 쓰지 않는다. 이름만 `.env.example`에 적고, 값은 각자 `.env`에 넣는다.
- `.env`는 커밋하지 않는다.

| 용도 | 변수 이름 |
|---|---|
| DB 접속 정보 | `DB_URL`, `DB_USERNAME`, `DB_PASSWORD` |
| docker compose MySQL 전용 | `DB_ROOT_PASSWORD`, `DB_PORT`(선택) |
| 공공데이터포털 서비스 키 (NCS·구인표준직무기술서·채용정보 공용) | `PUBLIC_DATA_SERVICE_KEY` |
| 커리어넷 API 키 | `CAREERNET_API_KEY` |
| 생성형 AI API 키 (SSAFY GMS) | `AI_API_KEY` |
| 생성형 AI 주소·모델 (선택, 기본값 있음) | `AI_BASE_URL`, `AI_MODEL` |

- 키 값은 키 담당(임주형)에게 Mattermost 개인 메시지로 받는다. 채널·문서·커밋에는 붙이지 않는다.
- 키가 비어 있어도 서버는 뜬다. 비어 있는 키 이름이 시작 로그에 WARN으로 나온다.

### 5.3 Database

MySQL 8.4는 `docker-compose.yml`로 띄운다. 팀원 모두 같은 버전을 쓴다.

1. `.env`에 `DB_USERNAME`(root 말고), `DB_PASSWORD`, `DB_ROOT_PASSWORD`를 넣는다.
2. 이미 설치된 MySQL 이 3306 포트를 쓰고 있으면 `.env`의 `DB_PORT`를 3307 처럼 바꾸고, `DB_URL`의 포트도 같은 값으로 바꾼다. 둘 중 하나만 바꾸면 접속에 실패한다. 띄우기 전에 바꿔야 한다.
3. 저장소 루트에서 `docker compose up -d`를 실행한다.
4. 처음 뜰 때 `jobslab` DB를 만들고 `schema.sql`, 역량 사전 시드, 공고 40건 시드, 조정용 20건 요구 역량·기술 시드를 차례로 넣는다. 이미 띄운 DB에는 마지막 파일만 따로 넣으면 된다([data/README](data/README.md)).
5. 처음부터 다시 넣으려면 `docker compose down -v`로 데이터까지 지우고 다시 띄운다.
6. 시연 데이터는 (작성 예정)이다.

### 5.4 Back-End

1. 5.2에서 만든 루트의 `.env`를 그대로 쓴다. 다시 복사하지 않는다(채운 값이 덮어써진다).
2. `backend` 폴더에서 서버를 실행한다: Git Bash·macOS `./gradlew bootRun`, PowerShell `.\gradlew.bat bootRun`, 명령 프롬프트 `gradlew.bat bootRun`. 서버는 루트의 `.env`를 읽는다.
3. 확인: `http://localhost:8080/api/health` 가 `{"status":"UP"}` 를 준다.
4. Swagger UI 주소: `http://localhost:8080/swagger-ui.html`
5. Windows 에서 8080 포트가 예약 범위에 걸려 "이미 사용 중" 오류가 나면 다른 포트로 띄운다: `./gradlew bootRun --args="--server.port=8200"` (PowerShell `.\gradlew.bat bootRun --args="--server.port=8200"`, 명령 프롬프트 `gradlew.bat bootRun --args="--server.port=8200"`). 이때 프론트는 `VITE_API_PROXY=http://localhost:8200` 을 `frontend/.env.local` 에 넣거나 셸에 두고 실행한다.
6. 운영자 화면(`/admin/**`)을 쓰려면 `.env` 에 `ADMIN_LOGIN_ID`·`ADMIN_PASSWORD`(8자 이상)를 넣고 백엔드를 다시 띄운다. 그 아이디가 없으면 운영자 계정을 한 번 만든다. 이미 일반 회원으로 있는 아이디는 바꾸지 않는다.

### 5.5 Front-End

1. `frontend` 폴더에서 의존성을 설치한다: `npm install`
2. 개발 서버를 실행한다: `npm run dev`. `/api` 요청은 `http://localhost:8080` 으로 넘긴다(`VITE_API_PROXY` 로 바꿀 수 있다).
3. 접속 주소: `http://localhost:5173`
4. 백엔드 없이 화면만 볼 때는 mock 모드로 띄운다. Git Bash·macOS: `VITE_USE_MOCK=true npm run dev`. PowerShell: `$env:VITE_USE_MOCK="true"; npm run dev`. 명령 프롬프트: `set VITE_USE_MOCK=true && npm run dev`. 매번 쓰기 싫으면 `frontend/.env.local`에 `VITE_USE_MOCK=true` 한 줄을 넣는다(커밋하지 않는다). 로그인 아이디·비밀번호는 비어 있지 않으면 되고, 아이디 `admin`은 운영자 권한이다. mock 데이터는 모두 가짜다.
5. 제출 전 검사(CI 와 같음): `npx oxlint .`, `npx eslint .`, `npm run build`

### 5.6 시연 계정

(작성 예정: 시연용 가상 계정은 비밀번호를 적지 않고 전달 방법만 쓴다.)

## 6. 폴더 구조

최종 구조는 구현 뒤에 맞춘다. 아래는 계획이다.

### 6.1 Front-End (Vue)

```text
src/
├── assets/          # 정적 자원 (이미지, 스타일)
├── components/      # 공통 컴포넌트 (4분면, 근거 카드 등)
├── views/           # 페이지 컴포넌트 (Login, Main, Detail 등)
├── router/          # Vue Router 설정 (인증 가드, 운영자 가드)
├── stores/          # Pinia 상태 관리 (auth, profile, experience, experiment)
├── services/        # Axios API 호출 모듈 (공통 401·403 처리)
├── App.vue          # 루트 컴포넌트
└── main.js          # 진입점
```

### 6.2 Back-End (Spring Boot)

```text
com.ssafy.jobslab/
├── global/
│   └── client/          # 외부 연동 (공공데이터 API, 생성형 AI, 커리어넷)
└── domain/
    ├── user/            # 회원, 인증, 프로필
    ├── experience/      # 경험 기록
    ├── checkin/         # 1분 체크인
    ├── analysis/        # 2축 점수, 4분면, 근거
    ├── ai/              # AI 작업, 결과, 호출 로그
    ├── experiment/      # 실험 제안, 실험, 회고
    ├── posting/         # 공고, 요구 역량, 스크랩
    ├── community/       # 팔로우, 게시판, 댓글
    └── challenge/       # 챌린지, 참여, 인증
```

- 각 도메인 패키지는 Controller–Service–Mapper(+ XML) 구조다.

## 7. 팀원·역할

| 이름 | 영역 | 주요 담당 |
|---|---|---|
| 유예린 | UX·화면 | 화면 설계서·공통 컴포넌트, 기록·체크인·직무·공고·4분면·AI·실험·홈·챌린지 화면, ERD 총괄, 제출 문서 취합, AI 사람 검토·정답 라벨링(임주형과) |
| 이인지 | 로그인·회원·커뮤니티 | 세션·CSRF·권한, 회원, 경험·체크인 API, 스크랩·공고 관리 API·화면(A-01), 팔로우·게시판·댓글·후기, schema.sql·Mapper·DB·Swagger·MR 리뷰 |
| 임주형 | AI·데이터 | 공공데이터·역량 사전, 공고 40건 등록, 2축 점수·4분면, AI 브리핑·실험 코칭, 실험·회고·전후 비교, 공고 검색·AI 추출·공백 분석, 운영자 화면(A-02\~A-04)·챌린지·AI 평가, API 키 관리 |

## 8. 산출물 목록

링크는 레포 루트의 `README.md`에서 본 경로다.

| 구분 | 산출물 | 파일 | 상태 |
|---|---|---|---|
| 설계 | 요구사항 정의서 | [docs/01_요구사항정의서.md](docs/01_요구사항정의서.md) | 초안 |
| 설계 | Use-Case Diagram | [docs/02_UseCase.md](docs/02_UseCase.md) | 초안 |
| 설계 | ER Diagram | [docs/직무실험실_ERD_초안_v1.3.md](docs/직무실험실_ERD_초안_v1.3.md) | 초안 |
| 설계 | WBS · Gantt Chart | [docs/03_WBS_Gantt.md](docs/03_WBS_Gantt.md) | 초안 |
| 설계 | 화면 설계서 (화면 목록·User Flow) | [docs/07_화면설계서.md](docs/07_화면설계서.md) · [docs/직무실험실_화면목록_UserFlow_v1.3.md](docs/직무실험실_화면목록_UserFlow_v1.3.md) | 초안 |
| 설계 | API 명세 | [docs/직무실험실_API명세_초안_v1.3.md](docs/직무실험실_API명세_초안_v1.3.md), Swagger | 초안 |
| 설계 | 최종 보고서 (이 문서) | [docs/04_README_초안.md](docs/04_README_초안.md) | 초안 |
| 정리 | 외부 API·생성형 AI 활용 문서 | [docs/05_외부API_AI활용.md](docs/05_외부API_AI활용.md) | 초안 |
| 구현 | Back-End 소스 코드 | [backend/](backend/) | 진행 |
| 구현 | Front-End 소스 코드 | [frontend/](frontend/) | 진행 |
| 구현 | DB `schema.sql` (테이블 + 초기 데이터 INSERT) | [schema.sql](schema.sql) · 시드 [data/seed/](data/seed/) | 진행 |
| 구현 | 활용 데이터셋 (csv, sql, 출처·가공 설명. 공고 40건 CSV(docs 또는 data 폴더)·`schema.sql` insert 포함) | (작성 예정) | 대기 |
| 정리 | 발표 자료 (PPT/PDF) | (작성 예정) | 대기 |

## 9. 팀원별 느낀점

### 임주형

(작성 예정)

### 유예린

(작성 예정)

### 이인지

(작성 예정)
