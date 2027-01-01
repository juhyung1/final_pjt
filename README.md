![Fitroute: 경험을 기록하고 작게 실험하며, 나에게 맞는 직무를 직접 확인하는 서비스. 기록, 분석, 실험, 비교 네 단계](docs/images/readme/banner.jpg)

# Fitroute

**"어떤 직무로 갈 생각이에요?"** 라는 질문에 추천 결과가 아니라 **직접 해 본 경험**으로 답할 수 있게 돕는다.<br>
경험을 기록하고, 작게 실험해 보며, 나에게 맞는 직무의 근거를 쌓는 서비스다.

`Java 25` `Spring Boot 4` `MyBatis` `MySQL 8.4` `Vue 3` `TypeScript` `Tailwind CSS 4` `Docker` `GitHub Actions` `Oracle Cloud`

[시연 영상](#시연-영상) · [사용 흐름](#사용-흐름) · [숫자로 보기](#숫자로-보기) · [문제 해결 사례](#문제-해결-사례) · [아키텍처](#3-아키텍처) · [실행 방법](#5-실행-방법) · [산출물](#8-산출물-목록)

---

## 시연 영상

| 프로젝트 소개와 실제 기능 (2분 14초) | 개발 이야기와 트러블슈팅 (3분 30초) |
|:---:|:---:|
| [![Fitroute 소개 영상 (2분 14초)](docs/demo/fitroute-intro-poster.jpg)](docs/demo/fitroute-intro.mp4) | [![Fitroute 개발 영상 (3분 30초)](docs/demo/fitroute-dev-poster.jpg)](docs/demo/fitroute-dev.mp4) |
| 어떤 고민에서 시작했는지, 기록부터 비교까지 실제 화면으로 보여 준다 | 구조, AI 성능 개선, 트러블슈팅 5개, 운영과 협업을 담았다 |
| [내려받기](docs/demo/fitroute-intro.mp4?raw=true) · [자막](docs/demo/fitroute-intro.srt) | [내려받기](docs/demo/fitroute-dev.mp4?raw=true) · [자막](docs/demo/fitroute-dev.srt) |

배포 서버가 내려가도 볼 수 있다. 화면에서 재생되지 않으면 "내려받기"를 누른다.

## 사용 흐름

| ① 기록 | ② 분석 |
|:---:|:---:|
| ![경험 기록 상세와 체크아웃](docs/images/readme/step1-record.jpg) | ![직무 4분면과 근거](docs/images/readme/step2-analysis.jpg) |
| 한 일과 함께 몰입도, 다시 하고 싶은 정도를 남긴다 | 해 본 정도와 다시 하고 싶은 정도로 직무를 4분면에 놓는다 |

| ③ 실험 | ④ 비교 |
|:---:|:---:|
| ![실험 목록](docs/images/readme/step3-experiment.jpg) | ![실험 전후 직무별 변화](docs/images/readme/step4-compare.jpg) |
| 근거가 부족한 직무는 AI가 제안한 작은 실험으로 직접 해 본다 | 실험 전과 후에 판단이 어떻게 달라졌는지 비교한다 |

| 공고와 내 기록의 차이 | 근거를 보여 주는 챗봇 |
|:---:|:---:|
| ![경험 공백 분석](docs/images/readme/posting-gap.jpg) | ![챗봇 대화와 근거](docs/images/readme/chatbot.jpg) |
| 공고가 많이 찾지만 내 기록에는 없는 역량을 찾는다 | 어떤 자료를 보고 답했는지 함께 보여 준다 |

## 숫자로 보기

| 기술 추출 F1 | 목록·검색 응답 p95 | 자동 테스트 | 트러블슈팅 기록 |
|:---:|:---:|:---:|:---:|
| **0.70 → 0.89** | **34\~86ms** | **2,900개 이상** | **178건** |
| 목표 0.80 · 평가용 공고 20건 | 목표 1초 이내 · 로컬 측정 | 프론트 단위 1,616 · 화면 1,319 | 결정 기록 68건 |

측정 조건과 한계는 [9. 측정·평가 결과](#9-측정평가-결과)와 [수치 기록](docs/juhyung1/metrics.md)에 있다. 기록 건수는 2027-01-01에 파일을 센 값이다.

## 문제 해결 사례

| 무슨 일이 있었나 (누르면 기록) | 원인 | 해결 |
|---|---|---|
| [팀원이 피드백을 쓰는 순간 기록 주인이 탈퇴하면 500 오류](docs/inji0212/troubleshooting/2026-12-08-탈퇴와-팀원-피드백-겹침-FK-오류.md) | 지우는 사이에 새 피드백이 들어옴 | 기록을 먼저 잠그고 지움. 동시성 테스트 12건 추가 |
| [공고 2건을 동시에 분석하면 저장이 교착 (10회 중 6회꼴)](docs/juhyung1/troubleshooting/2026-12-03-결과-저장-교착-재실행.md) | MySQL 저장 트랜잭션끼리 잠금이 엇갈림 | AI는 다시 부르지 않고 저장만 재실행. 확인 20건 모두 성공 |
| [승인받은 공공데이터 키가 403으로 거절됨](docs/juhyung1/troubleshooting/2026-12-01-공공데이터-키-이중-인코딩-403.md) | 이미 인코딩된 키를 한 번 더 인코딩 | 키 모양을 보고 한 번만 인코딩 |
| [늦게 온 응답이 지금 보는 글을 덮을 수 있음](docs/inji0212/troubleshooting/2026-12-03-화면-늦은-응답-13건.md) | 화면이 바뀐 뒤에도 이전 응답을 그대로 반영 | 요청마다 번호를 붙여 마지막 요청만 반영 |
| [배포 뒤 열어 둔 탭에서 버튼이 반응하지 않음](docs/inji0212/troubleshooting/2026-12-23-배포-뒤-옛-탭에서-화면이-안-열림.md) | 사라진 파일 요청에 서버가 200과 첫 페이지로 답함 | 없는 파일은 404, 옛 탭은 새 버전으로 다시 엶 |

더 많은 기록은 [기능과 기록 찾아보기](docs/OWNERSHIP.md)에 있다.

---

> **아래부터는 최종 보고서다.** 기준: 2026-12-23 · 담당: 유예린 (취합)<br>
> 긴 표는 접어 두었다. 제목 아래의 "펼치기"를 누르면 보인다.<br>
> 발표 자료는 저장소에 두지 않고 제출 zip 에 넣는다. 시연 영상만 [docs/demo](docs/demo/)에 둔다.<br>
> 프로젝트 처음 이름은 "직무실험실"이다. 설계 문서 파일 이름에 그대로 남아 있다.

## 1. 프로젝트 개요

| 항목 | 내용 |
|---|---|
| 프로젝트명 | Fitroute. 처음 이름은 "직무실험실"이었고(기획 단계), 설계 문서 파일 이름에 그대로 남아 있다 |
| 한 줄 소개 | 경험을 기록하고, 작게 실험해 보며, 나에게 맞는 직무의 근거를 쌓는 서비스 |
| 서비스 대상 | 개발·IT를 배우고 있지만, 직무가 다양해 나에게 맞는 길을 아직 찾지 못한 사람 |
| 1차 검증 대상 | SSAFY 교육생 (사용자 조사는 이번 범위에서 제외) |
| 직무 범위 | 백엔드, 프론트엔드, 데이터 엔지니어링, QA (MVP 4종) |
| 팀 | 임주형 · 유예린 · 이인지 |
| 개발 기간 | 2026-11-30 (기획·설계 시작, [WBS](docs/03_WBS_Gantt.md)) \~ 2026-12-23. 12/14에 1차 코드 동결과 배포를 했다 |
| 테스트·오류 수정 | 2026-12-15\~23. 그 사이 기능도 더 늘었다([4.4](#44-1214-뒤에-더한-것)). 12/23 운영 테스트 결과는 [9.2](#92-1223-운영-테스트) |
| 발표 | 2026-12-24 |

**핵심 흐름:** 경험 기록 → 1분 체크아웃 → 2축 분석(4분면) → AI 브리핑 → AI 실험 제안 → 수행·회고 → 재분석·전후 비교

- **2축:** 경험 근거 점수(해본 정도) / 다시 하고 싶은 정도
- **직무 실험:** 수업 과제·실습·프로젝트 안에서 그 직무의 작업을 작게(40분\~몇 시간) 해 보는 것
- **차별점:** 추천으로 끝내지 않고, 실험으로 근거가 쌓여 판단이 바뀌는 과정을 보여 준다.
- **원본 과제와의 관계:** 식단 기능(F1301\~F1305)은 경험 기록 CRUD·2축 분석으로 대체했다. 강사 확인 완료(11/30).

### 문제 정의

| 항목 | 내용 |
|---|---|
| 누구의 문제인가 | 개발·IT를 배우고 있지만, 직무가 다양해 나에게 맞는 길을 아직 찾지 못한 사람 |
| 무엇이 문제인가 | 직무가 다양해서, 내가 어떤 직무에 맞는지 판단할 근거가 부족하다. |
| 추천만으로 부족한 이유 | 추천 결과만으로는 근거를 확인할 수 없고, 직접 해 봤을 때의 판단도 알 수 없다. 그래서 추천으로 끝내지 않고 실험으로 근거를 쌓게 한다. |
| 서비스의 답 | 경험을 기록하면서 같은 화면의 1분 체크아웃으로 "몰입도·다시 하고 싶은 정도"를 남긴다. 두 축(해본 정도·다시 하고 싶은 정도)으로 직무를 4분면에 놓고, 근거가 부족한 곳은 AI가 작은 실험(40분~몇 시간)으로 제안한다. |
| 판단이 바뀌는 과정 | 실험을 하고 회고하면 재분석해서 전후를 비교한다. 추천으로 끝내지 않고, 근거가 쌓여 판단이 바뀌는 과정을 보여 준다. |

팀이 이 주제를 고른 이유는, 직무가 다양해 길을 정하기 어려운 사람이 추천 결과가 아니라 직접 해 본 경험으로 판단할 수 있게 돕고 싶었기 때문이다.

- 서버가 같은 입력으로 같은 점수를 계산한다. AI는 점수를 바꾸지 않고, 허용된 근거로 해석과 실험 제안만 만든다.
- 근거가 부족한 직무는 점수를 억지로 만들지 않고 "미확인"으로 둔다.
- 사용자 조사나 설문 수치는 이번 범위에 넣지 않았다. 위 내용은 팀이 정한 서비스 정의([명세서 요약](docs/직무실험실_명세서_요약_v1.3.md))를 풀어 쓴 것이다.

## 2. 기술 스택

| 구분 | 내용 |
|---|---|
| Back-End | Java 25, Spring Boot 4.2.0, Gradle(wrapper), MyBatis, Spring Security 세션 + CSRF, springdoc (Swagger), 테스트는 JUnit·H2 (`backend/build.gradle`) |
| Front-End | Vue 3, TypeScript, Vue Router 5, Pinia 4, Axios, Tailwind CSS 4, Vite 8 (`frontend/package.json`) |
| Database | MySQL 8.4 |
| 외부 데이터 | NCS 능력단위, 구인표준직무기술서, 공공기관 채용정보 API, 커리어넷 직업백과 |
| 생성형 AI | SSAFY GMS, 공고 추출과 AI 공고 도우미는 `gpt-4o`, 자소서 첨삭·다시 쓰기는 `gpt-4.1`, 챌린지 그림은 `gpt-image-2`, 그 밖의 AI 기능은 `gpt-4o-mini`(기본값), `AI_API_KEY` 하나. 한도 30,000 크레딧(토큰당 단가, 호출 1회 평균 `gpt-4o` 약 139·mini 약 6). 팀 키는 12/09에 만료됐고 12/11에 새 키로 바뀌었다 ([외부 API·AI 활용 §2.2](docs/05_외부API_AI활용.md)) |
| 개발 도구 | STS, Visual Studio Code, MySQL Workbench, Git, GitHub (개발), GitLab (최종 제출), Figma (와이어프레임·디자인 기준) |
| CI·배포 | GitHub Actions (`pr-validation.yml`: 백엔드 `gradlew clean build`, 프론트 oxlint·eslint·build, `e2e.yml`: `master` PR 의 Playwright 화면 테스트), `release/deploy` 브랜치가 갱신되면 이미지를 GHCR에 올리고 Oracle VM이 받아 간다 ([deploy/oci/README.md](deploy/oci/README.md)) |

- 개발은 GitHub([juhyung1/final_pjt](https://github.com/juhyung1/final_pjt)), 최종 제출은 SSAFY GitLab에서 한다.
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
  client -->|"HTTPS · SMTP"| etc["GitHub · 구글 로그인 · 메일"]
```

- 외부 API와 생성형 AI는 브라우저가 아니라 서버가 호출한다. 키는 서버에만 둔다.
- AI 작업은 `POST /api/ai-jobs`로 접수(202)하고, 프론트가 2초 간격으로 `GET /api/ai-jobs/{id}`를 조회한다(최대 60초).
- 새 알림은 `GET /api/notifications/stream`(SSE)으로 받는다.
- 공공기관 실시간 공고(`GET /api/postings/live`)는 10분 캐시한다.
- API 상세는 [API 명세](docs/직무실험실_API명세_초안_v1.3.md)와 Swagger UI를 따른다.
- DB 구조는 [ERD](docs/직무실험실_ERD_초안_v1.3.md)와 [schema.sql](schema.sql)을 따른다.

## 4. 주요 기능

요구사항 전체는 [요구사항 정의서](docs/01_요구사항정의서.md)에 있다. 명세 기능 F1301\~F1317 이 어느 화면에 있는지는 [4.3 화면](#43-화면) 표의 요구사항 칸에서, 과제 필수 기능 13개 대응은 [요구사항 정의서 2.3](docs/01_요구사항정의서.md#23-자율-프로젝트-필수-13개-대응)에서 찾는다.

### 4.1 원본 기능

<details>
<summary>펼치기: F1301~F1317 기능 표</summary>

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

</details>

### 4.2 고유 기능

<details>
<summary>펼치기: JL01~JL25 기능 표</summary>

구현 여부는 [요구사항 정의서](docs/01_요구사항정의서.md)와 [기능과 기록 찾아보기](docs/OWNERSHIP.md)의 기록을 따른다.

| ID | 기능 | 구분 |
|---|---|---|
| JL01 | 1분 체크아웃 | 필수 |
| JL02 | 직무·역량 사전, 공공데이터 연동 | 필수 |
| JL03 | 공고 검색 (등록 공고 + 실시간 공공기관 공고) | 필수 |
| JL04 | 관심 공고 스크랩 | 필수 |
| JL05 | AI 공고 추출·검수 | 필수 |
| JL06 | 공고 대비 경험 공백 분석 | 필수 |
| JL07 | 4분면·근거 상세 | 필수 |
| JL08 | 실험 계획 | 필수 |
| JL09 | 수행·회고·재분석 | 필수 |
| JL10 | 전후 비교 (S-16). 변화 흐름 타임라인은 JL10 확장 | 필수 (확장은 여유 시) |
| JL12 | 개인화된 홈 | 필수 |
| JL18 | 운영자 공고 관리 | 필수 |
| JL13 | 연속 기록·달성 배지 (S-26, S-27) | 여유 시 (구현) |
| JL14 | 익명 실험 후기, 회고에서 불러오기 (S-25) | 여유 시 (구현) |
| JL17 | 역할 희망 카드 (S-28) | 여유 시 (구현) |
| JL11 | 팀 초대·작업 피드백 (S-30, S-08 카드) | 여유 시 (구현) |
| JL15 | 멘토 읽기 전용 공유 (S-31, S-32, S-10 모달) | 여유 시 (구현) |
| JL16 | GitHub 계정 연결(OAuth)·링크 근거 (S-33, S-08 카드). 점수·AI 브리핑에는 쓰지 않는다 | 여유 시 (구현) |
| JL19 | 지원 상태 관리 (S-20, S-34 지원 관리) | 추가 (구현) |
| JL20 | 내 일정 (S-34 지원 관리) | 추가 (구현) |
| JL21 | 알림 (벨·패널·S-38 목록) | 추가 (구현) |
| JL22 | 자소서 초안·첨삭 (S-35) | 추가 (구현) |
| JL23 | 경험→역량 추천 | 추가 (구현) |
| JL24 | AI 공고 도우미 | 추가 (구현) |
| JL25 | 직무 비교 (D4, RAG 대표 시연, S-17 안의 AI 비교). 문장마다 근거 칩, 누르면 근거 원문 | 추가 (구현) |

</details>

### 4.3 화면

<details>
<summary>펼치기: 화면 48개의 경로와 권한</summary>

화면 ID는 [화면 설계서](docs/07_화면설계서.md), 경로는 `frontend/src/router/` (`index.ts`와 `communityRoutes.ts`·`scheduleRoutes.ts`·`coverLetterRoutes.ts`·`githubRoutes.ts`) 기준이다. 권한은 공개 / 회원(로그인 필요) / 운영자(ADMIN)다. ID 가 `-` 인 화면은 화면 ID 를 정하지 않고 나중에 더한 화면이다.

| ID | 이름 | 경로 | 권한 | 요구사항 |
|---|---|---|---|---|
| S-01 | 로그인 (비밀번호 찾기·재설정 포함) | `/login`, `/find-password`, `/reset-password` | 공개 | F1310 |
| S-02 | 회원가입 (이메일 인증) | `/signup` | 공개 | F1306 |
| S-03 | 마이페이지 | `/me` | 회원 | F1307~F1309 |
| S-04 | 공개 프로필 | `/users/:id` | 회원 | F1307, F1311 |
| S-05 | 홈 | `/` | 회원 | JL12 |
| S-06 | 경험 기록 목록 | `/experiences` | 회원 | F1302 |
| S-07 | 경험 기록 작성·수정 (새 기록은 1분 체크아웃 포함) | `/experiences/new`, `/experiences/:id/edit` | 회원 | F1301, F1303, JL01 |
| S-08 | 경험 기록 상세 | `/experiences/:id` | 회원 | F1302~F1304 |
| S-09 | 1분 체크아웃 (모달) | 경로 없음 (S-08에서 열림) | 회원 | JL01 |
| S-10 | 직무 분석 (4분면) | `/analysis` | 회원 | F1305, F1316, JL07 |
| S-11 | 근거 상세 (패널) | 경로 없음 (S-10에서 열림) | 회원 | JL07 |
| S-12 | AI 실험 제안 | `/experiments/proposals` | 회원 | F1317, JL08 |
| S-13 | 실험 목록 | `/experiments` | 회원 | JL08 |
| S-14 | 실험 상세 | `/experiments/:id` | 회원 | JL08, JL09 |
| S-15 | 회고 작성 | `/experiments/:id/retro` | 회원 | F1317, JL09 |
| S-16 | 전후 비교 | `/experiments/:id/compare` | 회원 | JL10 (변화 흐름은 JL10 확장) |
| S-17 | 직무 비교 (직무 고르기·AI 비교) | `/jobs` | 회원 | JL02, JL25 |
| S-18 | 직무 상세 | `/jobs/:id` | 회원 | JL02 |
| S-19 | 공고 검색 | `/postings` | 회원 | JL03 |
| S-20 | 공고 상세 | `/postings/:id` | 회원 | JL03, JL04, JL19 |
| S-21 | 관심 공고 | `/scraps` | 회원 | JL04 |
| S-22 | 경험 공백 분석 | `/jobs/:id/gap` | 회원 | JL06 |
| S-23 | 게시판 목록 | `/community` | 회원 | F1314 |
| S-24 | 게시글 상세 | `/community/:id` | 회원 | F1314, F1315 |
| S-25 | 게시글 작성·수정 | `/community/new`, `/community/:id/edit` | 회원 | F1314, JL14 |
| S-26 | 챌린지 목록 | `/experiments/challenges` | 회원 | F1312, JL13 |
| S-27 | 챌린지 상세 | `/experiments/challenges/:id` | 회원 | F1312, F1313, JL13 |
| S-28 | 역할 희망 카드 | `/cards` | 회원 | JL17 |
| S-30 | 팀 | `/team` | 회원 | JL11 |
| S-31 | 공유 관리 | `/shares` | 회원 | JL15 |
| S-32 | 공유 결과 보기 | `/shared/:token` | 비회원 포함 | JL15 |
| S-33 | GitHub 연결 | `/github` | 회원 | JL16 |
| S-34 | 지원 관리 (지원 상태·내 일정) | `/schedules` | 회원 | JL19, JL20 |
| S-35 | 자소서 초안·첨삭 | `/postings/:id/cover-letter` | 회원 | JL22 |
| S-36 | 랜딩 | `/welcome` | 공개 | (요구사항 ID 없음) |
| S-37 | 진행 기록 | `/analysis/progress` | 회원 | (요구사항 ID 없음) |
| S-38 | 알림 목록 | `/notifications` | 회원 | JL21 |
| S-39 | 직무 AI 비교 (S-17 안) | `/jobs#compare` (옛 주소 `/jobs/compare` 는 여기로 넘어간다) | 회원 | JL25 |
| - | 구글 가입 | `/signup/google` | 공개 | F1306 |
| - | 설정 | `/settings` | 회원 | F1308 |
| - | 커뮤니티 내 활동 | `/community/activity` | 회원 | F1314 |
| - | 자소서 목록 | `/cover-letters` | 회원 | JL22 |
| - | 실시간 공고 상세 | `/postings/live/:id` | 회원 | JL03 |
| A-01 | 공고 관리 | `/admin/postings` | 운영자 | JL18, JL05 |
| A-02 | 추출 검수 | `/admin/requirements` | 운영자 | JL05 |
| A-03 | 챌린지 등록 | `/admin/challenges` | 운영자 | F1312 |
| A-04 | 회원 권한 | `/admin/users` | 운영자 | F1314 (멘토 권한) |
| - | 운영자 대시보드 | `/admin/dashboard` | 운영자 | (요구사항 ID 없음) |
| - | 운영 설정 (챗봇 스위치) | `/admin/settings` | 운영자 | (요구사항 ID 없음) |

- 화면은 모두 48개다(`frontend/src/router/` 기준, 12/23). 화면 ID 가 있는 41개(S-01\~S-28·S-30\~S-38 37개 + A-01\~A-04)와 ID 가 없는 7개다. S-29 는 쓰지 않고, S-39 는 S-17 안으로 들어가 따로 세지 않는다.
- S-09와 S-11은 모달·패널이라 라우트가 없다. 나머지 화면은 모두 라우트가 있다.
- 하단 링크의 정적 안내 화면(`/about`, `/terms`, `/privacy`)은 번호가 없고 공개다. 권한이 없으면 `/forbidden`, 없는 경로는 404 화면(`NotFoundView`)으로 간다.
- 비로그인은 공개 화면만 본다(12/21부터, `utils/accessGate.ts`). `/`에 가면 랜딩(`/welcome`)이 열리고, 다른 회원 화면에 가면 로그인 화면으로 보냈다가 로그인한 뒤 원래 화면으로 돌아온다. 일반 회원이 운영자 화면에 가면 권한 없음 화면으로 보낸다.
- 이전 경로 `/challenges`, `/community/challenges`는 `/experiments/challenges`로 넘어간다(`communityRoutes.ts`).

</details>

### 4.4 12/14 뒤에 더한 것

<details>
<summary>펼치기: 추가 기능과 기록</summary>

| 기능 | 내용 | 기록 |
|---|---|---|
| AI 도우미 챗봇 | 저장소의 공개 근거로 답한다. 처음에는 꺼져 있고 운영자가 켠다 | [05 문서 5.7](docs/05_외부API_AI활용.md#57-챗봇-프롬프트-평가와-서비스-적용-1221-발표-전-적용으로-바뀜) |
| AI 작업 중단 | 기다리는 AI 작업을 그만둔다 | [기록](docs/ares-0410/changes/2026-12-23-WT-07-AI-도우미-말풍선과-중단-버튼.md) |
| 실시간 공고 | 상세 화면, 관심 저장, 지원 상태 | [기록](docs/juhyung1/changes/2026-12-22-실시간-공고-상세와-관심-저장.md) |
| 자소서 저장·목록 | 쓰던 자소서를 저장하고 목록에서 다시 연다 | [기록](docs/inji0212/changes/2026-12-23-자소서-목록과-저장.md) |
| 자소서 구조 진단·다시 쓰기 | 모자란 항목을 짚어 되묻고, 답한 사실을 넣어 글을 다시 쓴다 | [기록](docs/inji0212/changes/2026-12-23-자소서-구조-진단과-다시-쓰기.md) |
| 지원 관리 | 지원 상태와 내 일정을 한 화면에 합쳤다 | [기록](docs/inji0212/changes/2026-12-23-지원-관리로-합치기.md) |
| 구글 로그인, 이메일 인증 가입·비밀번호 찾기 | 12/23부터 가입은 4단계이고 이름을 받지 않는다 | [기록](docs/ares-0410/changes/2026-12-21-WT-07-구글-로그인.md) |
| 커뮤니티 | 조회수·좋아요·스크랩·신고, 댓글 답글, 내 활동 | [기록](docs/inji0212/changes/2026-12-15-커뮤니티-조회수-좋아요-스크랩-신고.md) |
| 실시간 알림 | SSE 로 받아 바로 보여 준다 | [기록](docs/inji0212/changes/2026-12-21-실시간-알림과-멘토-신청.md) |
| 운영자 대시보드 | 주요 숫자, 최근 7일 AI 호출 수, 처리할 일 | [기록](docs/inji0212/changes/2026-12-15-운영자-대시보드-AI-사용량.md) |
| 화면 디자인 개편 | 공통 디자인과 주요 화면을 다시 만들었다 | [화면 설계서](docs/07_화면설계서.md) |

- 멘토 신청은 서버 API 만 남아 있다. 화면은 12/23에 뺐다.

</details>

## 5. 실행 방법

> 팀원 노트북(Windows)에서 쓰는 방법이다. 12/08에 새로 받은 폴더에서 DB·백엔드·프론트가 뜨는 것을 확인했다([기록](docs/ares-0410/changes/2026-12-08-README-새-환경-실행-확인.md)). 그 뒤에 `schema.sql`·시드·`.env.example`이 바뀌었고, 이 순서를 처음부터 다시 따라 하는 확인은 하지 않았다. 아래 명령은 12/23 코드의 `docker-compose.yml`·`package.json`·`application.yml`·`.env.example`과 맞춰 보았다.

### 5.1 사전 준비

| 항목 | 버전 |
|---|---|
| JDK | 25 (`backend/build.gradle`의 toolchain) |
| `Node.js` | 22.18 이상 또는 24.12 이상 (`frontend/package.json` engines) |
| Docker Desktop | MySQL 8.4 를 docker compose 로 띄울 때 |
| MySQL | 8.4 |

### 5.2 환경 변수

<details>
<summary>펼치기: .env 만드는 방법과 변수 이름</summary>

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
| 공고 추출만 쓰는 모델·temperature (선택, 기본값 `gpt-4o`·`0`. 크레딧을 아끼려면 `gpt-4o-mini`) | `AI_EXTRACT_MODEL`, `AI_EXTRACT_TEMPERATURE` |
| 챗봇 차단막·챌린지 이미지 모델 (선택, 기본 `true`·`gpt-image-2`) | `AI_ASSISTANT_ENABLED`, `AI_IMAGE_MODEL` |
| 공유 링크 다시 복사 (선택. base64로 쓴 32바이트, 비우면 이 기능만 꺼진다) | `SHARE_TOKEN_KEY` |
| AI 공고 도우미만 쓰는 모델 (선택, 기본값 `gpt-4o`. 크레딧을 아끼려면 `gpt-4o-mini`) | `AI_HELPER_MODEL` |
| 자소서 첨삭·다시 쓰기만 쓰는 모델 (선택, 기본값 `gpt-4.1`. 크레딧을 아끼려면 `gpt-4o-mini`) | `AI_COVER_MODEL` |
| 커리어넷 직무 설명 받기 (선택, 기본 `false`. 처음 한 번만 `true`) | `CAREERNET_SYNC_ON_STARTUP` |
| AI 하루 한도·평가용 공고 추출 허용·시작 때 남은 작업 정리 (선택, 기본 20회·`false`·`true`) | `AI_DAILY_LIMIT`, `AI_ALLOW_EVAL_EXTRACT`, `AI_RECOVER_ON_STARTUP` |
| AI 하루 한도만 풀어 줄 계정 (선택, 쉼표로 구분한 로그인 아이디 또는 인증된 이메일, 기본 없음, 운영자 권한은 주지 않음) | `AI_UNLIMITED_ACCOUNTS` |
| 업로드 파일 폴더 (선택, 기본 `uploads`) | `UPLOAD_DIR` |
| GitHub 계정 연결 OAuth (셋 중 하나라도 비면 연결 버튼이 꺼진다) | `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_REDIRECT_URI` |
| 구글 로그인 OAuth (셋 중 하나라도 비면 "준비 중" 안내, 리디렉션 URI 는 `…/api/auth/google/callback`) | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` |
| 이메일 가입·비밀번호 찾기 메일 (Gmail SMTP. 비어 있으면 두 기능만 "준비 중", 로그인·구글 가입은 그대로) | `MAIL_USERNAME`, `MAIL_PASSWORD`(앱 비밀번호), `APP_BASE_URL`(메일 속 링크의 주소), `MAIL_FROM`·`MAIL_HOST`·`MAIL_PORT`·`MAIL_CLIENT_HOURLY_LIMIT`(선택) |
| 메일을 보내지 않고 파일로 쓰기 (로컬 확인용. `APP_BASE_URL` 이 localhost 일 때만 켜진다) | `MAIL_OUTBOX_DIR` |

- 키 값은 키 담당(임주형)에게 Mattermost 개인 메시지로 받는다. 채널·문서·커밋에는 붙이지 않는다.
- 외부 연동 키는 비어 있어도 서버가 뜨고 그 기능만 꺼진다. 비어 있는 키 이름이 시작 로그에 WARN으로 나온다. DB 값 네 개(`DB_URL`, `DB_USERNAME`, `DB_PASSWORD`, `DB_ROOT_PASSWORD`)는 꼭 채운다.

</details>

### 5.3 Database

MySQL 8.4는 `docker-compose.yml`로 띄운다. 팀원 모두 같은 버전을 쓴다.

1. `.env`에 `DB_USERNAME`(root 말고), `DB_PASSWORD`, `DB_ROOT_PASSWORD`를 넣는다. `DB_URL`은 `.env.example`의 예시 값을 그대로 쓴다.
2. 이미 설치된 MySQL 이 3306 포트를 쓰고 있으면 `.env`의 `DB_PORT`를 3307 처럼 바꾸고, `DB_URL`의 포트도 같은 값으로 바꾼다. 둘 중 하나만 바꾸면 접속에 실패한다. 띄우기 전에 바꿔야 한다.
3. Docker Desktop을 먼저 실행해 두고(꺼져 있으면 `failed to connect to the docker API` 오류) 저장소 루트에서 `docker compose up -d`를 실행한다. 컨테이너 이름이 `jobslab-mysql` 로 고정이라, 같은 PC의 다른 폴더에서 띄운 컨테이너가 남아 있으면 `container name "/jobslab-mysql" is already in use` 로 실패한다. 다른 폴더(다른 클론·워크트리)에서 띄우려면 기존 폴더에서 먼저 `docker compose down`을 실행한다(`-v`는 붙이지 않는다. DB 데이터 볼륨까지 지워진다).
4. 처음 뜰 때 `jobslab` DB를 만들고 `schema.sql`(테이블 정의만, INSERT 없음), 역량 사전 시드, 공고 40건 시드, 조정용 20건 요구 역량·기술 시드, 기술 별칭 시드를 번호 순서대로 넣는다. 이미 쓰던 DB에 기술 별칭만 더하려면 `backend/migrations/2026-12-11-representative-skill-alias.sql`을 적용한다([data/README](data/README.md)). `schema.sql`은 빈 볼륨에만 적용되므로, 예전에 만든 볼륨 그대로 띄우면 `Unknown column 'j.experience_id'` 같은 오류로 알림 조회가 500이 되고 가입 직후 "일시적인 오류" 토스트가 뜬다. 이때는 `backend/migrations/`의 SQL을 이름 순서로 적용하되, 파일 맨 위 `-- depends-on:`에 적힌 선행 파일이 있으면 그 파일을 먼저 적용한다(예: `2026-12-07-ai-job-experiment-id`는 `2026-12-07-skill-tag-suggestion`이 먼저다. 이름 순서로만 하면 `experience_id` 칸이 없어 실패한다). 규칙은 [backend/migrations/README.md](backend/migrations/README.md)의 "이름 순서와 다른 선행 관계"를 따르고, 이미 들어간 칸을 만드는 파일은 건너뛴다. 아니면 5번처럼 볼륨을 새로 만든다.
5. 처음부터 다시 넣으려면 `docker compose down -v`로 데이터까지 지우고 다시 띄운다.
6. 새 DB 에는 위 시드만 들어간다. 회원·경험·커뮤니티 글 같은 시연 데이터는 없다. 시연용 챌린지·커뮤니티 글을 넣는 스크립트는 [data/README](data/README.md)에 있다.

### 5.4 Back-End

1. 5.2에서 만든 루트의 `.env`를 그대로 쓴다. 다시 복사하지 않는다(채운 값이 덮어써진다).
2. `backend` 폴더에서 서버를 실행한다: Git Bash·macOS `./gradlew bootRun`, PowerShell `.\gradlew.bat bootRun`, 명령 프롬프트 `gradlew.bat bootRun`. 서버는 루트의 `.env`를 읽는다. `.env`를 셸에서 `source`로 읽지 않는다. `DB_URL`의 `&` 때문에 값이 잘려 백엔드가 뜨지 않는다. 서버가 직접 읽는다.
3. 확인: `http://localhost:8080/api/health` 가 `{"status":"UP","commit":"..."}` 를 준다(`commit`은 배포된 빌드의 커밋이고 로컬에서는 `unknown`이다).
4. Swagger UI 주소: `http://localhost:8080/swagger-ui.html`
5. Windows 에서 8080 포트가 예약 범위에 걸려 "이미 사용 중" 오류가 나면 다른 포트로 띄운다: `./gradlew bootRun --args="--server.port=8200"` (PowerShell `.\gradlew.bat bootRun --args="--server.port=8200"`, 명령 프롬프트 `gradlew.bat bootRun --args="--server.port=8200"`). 이때 프론트는 `VITE_API_PROXY=http://localhost:8200` 을 `frontend/.env.local` 에 넣거나 셸에 두고 실행한다.
6. 운영자 화면(`/admin/**`)을 쓰려면 `.env` 에 `ADMIN_LOGIN_ID`·`ADMIN_PASSWORD`(8자 이상)를 넣고 백엔드를 다시 띄운다. 그 아이디가 없으면 운영자 계정을 한 번 만든다. 이미 일반 회원으로 있는 아이디는 바꾸지 않는다.
7. 이메일 가입·비밀번호 찾기를 Gmail 없이 로컬에서 해 보려면 `.env` 에 `APP_BASE_URL=http://localhost:5173`, `MAIL_OUTBOX_DIR=mail-outbox` 를 둔다. 메일 대신 `backend/mail-outbox/` 에 파일이 생기고, 이름이 가장 늦은 파일에 인증 번호나 재설정 링크가 있다.
8. 챗봇은 처음에 꺼져 있다. `.env` 에 `AI_API_KEY`를 넣고 운영자로 로그인해 `/admin/settings`에서 켠다.

### 5.5 Front-End

1. `frontend` 폴더에서 의존성을 설치한다: `npm ci`. 잠금 파일(`package-lock.json`) 그대로 설치한다. `npm install` 은 npm 버전에 따라 이 파일을 바꿔 변경된 파일이 생긴다.
2. 개발 서버를 실행한다: `npm run dev`. `/api` 요청은 `http://localhost:8080` 으로 넘긴다(`VITE_API_PROXY` 로 바꿀 수 있다).
3. 접속 주소: `http://localhost:5173`
4. 백엔드 없이 화면만 볼 때는 mock 모드로 띄운다. Git Bash·macOS: `VITE_USE_MOCK=true npm run dev`. PowerShell: `$env:VITE_USE_MOCK="true"; npm run dev`. 명령 프롬프트: `set VITE_USE_MOCK=true && npm run dev`. 매번 쓰기 싫으면 `frontend/.env.local`에 `VITE_USE_MOCK=true` 한 줄을 넣는다(커밋하지 않는다). 로그인 아이디·비밀번호는 비어 있지 않으면 되고, 아이디 `admin`은 운영자 권한이다. 이메일 인증 번호는 `123456`이다. mock 데이터는 모두 가짜다.
5. 제출 전 검사(CI 와 같음): `npx oxlint .`, `npx eslint .`, `npm run build`. 화면 규칙 테스트는 `frontend` 폴더에서 `npm test`, 브라우저 화면 테스트는 `npm run test:e2e`(Playwright)로 돌린다. 백엔드는 `backend` 폴더에서 `./gradlew test` (CI는 `clean build`)

### 5.6 시연 계정

시연 계정의 접속 정보는 팀이 따로 전달한다. 문서에는 적지 않는다.

### 5.7 서버 배포

`release/deploy` 브랜치가 갱신되면 GitHub Actions(`.github/workflows/deploy.yml`)가 검증과 이미지 빌드를 마치고 GHCR에 올린다. 서버(Oracle VM)는 `deploy/oci/`의 스크립트가 3분마다 새 이미지를 확인해 교체하고, 헬스체크에 실패하면 되돌린다. 설치와 설정은 [deploy/oci/README.md](deploy/oci/README.md), 운영용 compose는 [compose.production.yml](compose.production.yml)을 본다. 서비스 주소는 <https://fitroute.duckdns.org> 다(12/22 확인, [기록](docs/ares-0410/changes/2026-12-21-WT-07-구글-로그인.md)).

## 6. 폴더 구조

12/23 기준 실제 구조다. 도메인·화면은 계속 늘었으므로 자세한 위치는 [기능과 기록 찾아보기](docs/OWNERSHIP.md)를 본다.

### 6.1 저장소 루트

<details>
<summary>펼치기: 폴더 설명</summary>

```text
backend/            # Spring Boot 서버 (Gradle). migrations/ 에 기존 DB용 SQL
frontend/           # Vue 3 + TypeScript 화면 (Vite)
data/               # 시드 SQL·CSV, 변환 스크립트, 평가·측정 자료 (data/README.md)
deploy/             # 서버 배포 설정 (oci/ 자동 업데이트)
experiments/        # 챗봇 평가 실험 (assistant_eval/)
docs/               # 설계 문서와 개발 기록 (docs/README.md)
schema.sql          # DB 테이블 정의 (docker compose 가 처음 뜰 때 넣는다)
docker-compose.yml  # 로컬 MySQL 8.4
compose.production.yml  # 서버용 compose
.env.example        # 환경 변수 이름 (값은 .env 에)
```

</details>

### 6.2 Front-End (Vue)

<details>
<summary>펼치기: frontend 폴더 설명</summary>

```text
frontend/src/
├── api/             # Axios 호출 모듈과 mock (http.ts 에서 공통 401 처리)
├── components/      # 공통 컴포넌트 (common, layout 등)
├── composables/     # 여러 화면이 쓰는 조합 함수 (useAiJob 등)
├── features/        # 기능별 묶음 (account, analysis, experience, experiment, posting, community, ...)
├── router/          # Vue Router 설정 (index.ts + 기능별 라우트 파일, 가드)
├── stores/          # Pinia 상태 관리 (auth 등)
├── styles/          # 디자인 토큰·공통 스타일
├── types/ · utils/  # 타입과 순수 함수
├── views/           # 페이지 컴포넌트
├── App.vue
└── main.ts          # 진입점
frontend/tests/      # node --test 로 도는 화면 규칙 테스트 (*.test.mjs)
frontend/e2e/        # Playwright 화면 테스트
```

</details>

### 6.3 Back-End (Spring Boot)

<details>
<summary>펼치기: backend 패키지 설명</summary>

```text
com.ssafy.jobslab/
├── global/
│   ├── auth/ config/ controller/ dto/ error/   # 세션·보안 설정, 공통 응답·오류
│   └── client/          # 외부 연동 (ai, publicdata, careernet, github, google, mail)
└── domain/
    ├── auth/            # 로그인, 회원, 관리자 회원 권한
    ├── admin/           # 운영자 대시보드
    ├── experience/      # 경험 기록, 역량 태그 추천
    ├── checkin/         # 1분 체크아웃
    ├── analysis/        # 2축 점수, 4분면, 근거
    ├── ai/              # AI 작업, 브리핑, 공고 추출
    ├── experiment/      # 실험 제안, 실험, 회고
    ├── posting/         # 공고, 요구 역량, 스크랩, 경험 공백
    ├── job/             # 직무·역량 사전
    ├── application/     # 지원 상태
    ├── coverletter/     # 저장한 자소서
    ├── mentor/          # 멘토 신청 (화면 없음)
    ├── schedule/        # 내 일정
    ├── notification/    # 알림
    ├── community/       # 팔로우, 게시판, 댓글
    ├── challenge/       # 챌린지, 참여, 인증
    ├── team/            # 팀 초대, 작업 피드백
    ├── share/           # 멘토 읽기 전용 공유
    ├── github/          # GitHub 계정 연결, 링크 근거
    └── home/            # 개인화된 홈
```

- 각 도메인 패키지는 Controller–Service–Mapper 구조를 기본으로 하고, MyBatis 를 쓰는 쿼리는 `src/main/resources/mapper/` 의 MyBatis XML 에 있다.

</details>

## 7. 팀원·역할

| 이름 (GitHub) | 영역 | 주요 담당 |
|---|---|---|
| 유예린 (ares-0410) | UX·화면 | 화면 설계서·공통 컴포넌트, 기록·체크아웃·직무·공고·4분면·AI·실험·홈·챌린지 화면, ERD 총괄, 제출 문서 취합, AI 사람 검토·정답 라벨링(임주형과) |
| 이인지 (inji0212) | 로그인·회원·커뮤니티 | 세션·CSRF·권한, 회원, 경험·체크아웃 API, 스크랩·공고 관리 API·화면(A-01), 팔로우·게시판·댓글·후기, schema.sql·Mapper·DB·Swagger·MR 리뷰 |
| 임주형 (juhyung1) | AI·데이터 | 공공데이터·역량 사전, 공고 40건 등록, 2축 점수·4분면, AI 브리핑·실험 코칭, 실험·회고·전후 비교, 공고 검색·AI 추출·공백 분석, 운영자 화면(A-02\~A-04)·챌린지·AI 평가, API 키 관리 |

역할은 12/01에 정한 영역 기준이고([명세서 요약 4절](docs/직무실험실_명세서_요약_v1.3.md)), 그 뒤에 늘어난 기능의 담당은 [요구사항 정의서](docs/01_요구사항정의서.md)의 API·화면 담당 칸과 [기능과 기록 찾아보기](docs/OWNERSHIP.md)를 따른다. 개인 작업 기록은 `docs/<GitHub ID>/` 폴더에 있다.

## 8. 산출물 목록

링크는 레포 루트의 `README.md`에서 본 경로다. 파일 이름의 "초안"은 처음 만들 때 붙인 이름이다.

| 구분 | 산출물 | 파일 | 상태 |
|---|---|---|---|
| 설계 | 요구사항 정의서 | [docs/01_요구사항정의서.md](docs/01_요구사항정의서.md) | 12/23 갱신 |
| 설계 | Use-Case Diagram | [docs/02_UseCase.md](docs/02_UseCase.md) | 12/22 갱신 |
| 설계 | ER Diagram | [docs/직무실험실_ERD_초안_v1.3.md](docs/직무실험실_ERD_초안_v1.3.md) | 12/23 갱신 |
| 설계 | WBS · Gantt Chart | [docs/03_WBS_Gantt.md](docs/03_WBS_Gantt.md) | 12/22 갱신 |
| 설계 | 화면 설계서 (화면 목록·User Flow) | [docs/07_화면설계서.md](docs/07_화면설계서.md) · [docs/직무실험실_화면목록_UserFlow_v1.3.md](docs/직무실험실_화면목록_UserFlow_v1.3.md) | 12/23 갱신 (화면 목록은 12/22) |
| 설계 | API 명세 | [docs/직무실험실_API명세_초안_v1.3.md](docs/직무실험실_API명세_초안_v1.3.md), Swagger | 12/23 갱신 |
| 구현 | Back-End 소스 코드 | [backend/](backend/) | 12/23 기준 |
| 구현 | Front-End 소스 코드 | [frontend/](frontend/) | 12/23 기준 |
| 구현 | DB 스키마와 초기 데이터 | [schema.sql](schema.sql): 테이블 55개 정의만 있고 INSERT 는 없다. 초기 데이터는 [data/seed/](data/seed/)의 시드 SQL 4개(역량 사전·공고·요구 역량·기술 별칭)에 있다 | 있음 |
| 구현 | 활용 데이터셋 (csv, sql, 출처·가공 설명. 공고 40건 CSV 포함) | 설명: [data/README.md](data/README.md) · 외부 데이터 정리: [docs/05_외부API_AI활용.md](docs/05_외부API_AI활용.md#11-외부-데이터와-api)<br>① 역량 사전: 공공데이터포털 NCS 능력단위·구인표준직무기술서 CSV(원본은 `data/raw/`, 용량 때문에 Git 제외)에서 [build_dictionary_v1.py](data/scripts/build_dictionary_v1.py)로 직무 4·능력단위 25·기준선 27항목을 골라 [seed_dictionary_v1.sql](data/seed/dictionary_v1/seed_dictionary_v1.sql) 생성 ([선정 기준](docs/08_역량사전_v1.md))<br>② 공고 40건(직무별 10건, 직접 수집): [job_posting.csv](data/seed/postings_v1/job_posting.csv) · [seed_postings_v1.sql](data/seed/postings_v1/seed_postings_v1.sql) · [설계](docs/juhyung1/decisions/2026-12-01-공고-40건-시드.md)<br>③ 공고의 요구 역량·기술(공고 40건 중 요구 역량이 있는 39건·349행, 12/05 기준. 평가용 공고 1건은 사람 정답에 요구가 없어 0건): [seed_requirements_v1.sql](data/seed/requirements_v1/seed_requirements_v1.sql) · 기술 별칭 117개: [seed_skill_alias_v1.sql](data/seed/skill_alias_v1/seed_skill_alias_v1.sql)<br>적재: `schema.sql`(테이블)에 이어 위 SQL 4개를 [docker-compose.yml](docker-compose.yml)이 새 DB 초기화 때 순서대로 넣는다. 공공기관 채용정보(ALIO)·커리어넷 API는 호출 시점에 가져오며 시드가 아니다 | 있음 |
| 정리 | 최종 검증 기록 (요구사항별 테스트 결과) | [docs/09_최종_검증_기록.md](docs/09_최종_검증_기록.md) | 12/24 작성 |
| 정리 | 최종 보고서 (이 문서) | [README.md](README.md). 처음 틀은 [docs/04_README_초안.md](docs/04_README_초안.md) | 있음 |
| 정리 | 발표 자료 (PPT/PDF) | 제출 zip 에 포함 (저장소에는 두지 않는다) | 제작 중 |
| 정리 | 시연 영상 2편 (내레이션·자막 포함) | [소개와 실제 기능](docs/demo/fitroute-intro.mp4) · [개발 이야기](docs/demo/fitroute-dev.mp4) | 2027-01-01 추가 |
| 정리 | 외부 API·생성형 AI 활용 문서 | [docs/05_외부API_AI활용.md](docs/05_외부API_AI활용.md) | 12/23 갱신 |
| 정리 | 개발 기록 (결정·변경·문제 해결·수치) | [docs/README.md](docs/README.md) · [팀 핸드북](docs/TEAM_HANDBOOK.md) · [기능과 기록 찾아보기](docs/OWNERSHIP.md) | 있음 |

## 9. 측정·평가 결과

숫자는 모두 기록에서 가져왔고, 측정 조건과 기록 위치를 함께 적었다. 재지 않은 것은 "측정하지 않음"으로 적었다.

### 9.1 측정 결과

| 요구사항 | 결과 | 조건 | 기록 |
|---|---|---|---|
| F1301\~F1317 기능 회귀 테스트 | 백엔드 전체 테스트 성공, 프론트 단위 테스트 1,616개 통과, 화면 자동 테스트 1,319개 통과. 실패 0 | 12/24 master `e7bc612`. 화면 테스트는 mock API, 360·390·1280px. 재시도 뒤 통과 1개, 화면 너비 조건으로 건너뜀 72개 | [최종 검증 기록 2절](docs/09_최종_검증_기록.md#2-기능별-회귀-테스트-f1301f1317) |
| NF1304 정확성: 분석 점수 | 고정 입력 13건의 기대 점수와 실제 점수가 모두 같음 | 12/24 `e7bc612`의 점수 계산 코드 | [최종 검증 기록 4.4](docs/09_최종_검증_기록.md#44-nf1304-정확성) |
| NF1303 응답성 (p95 1초 이내 목표) | 5개 목록·검색 API 모두 p95 34.1\~85.5ms로 통과 | 12/07 공식 측정. 로컬 docker MySQL 8.4, 표마다 1,000건, 순차 100회 호출, 예열 10회 제외, 공개 API는 쿠키 없음 | [측정 기록](docs/inji0212/changes/2026-12-05-WT-03-NF1303-p95-측정-준비.md#공식-측정-1207) |
| NF1304 정확성: 브리핑 사람 검토 | 브리핑 10건·주장 18개 중 지원됨 14, 부분 지원 4, 지원 안 됨 0 (12/05, 검토자 2명) | 테스트 회원 10명의 가짜 기록, `briefing-v2` | [05 문서 5.2](docs/05_외부API_AI활용.md#52-브리핑-사람-검토-10건) |
| NF1304 정확성: 공고 추출 F1 | `gpt-4o` 설정 micro F1 0.894 (목표 0.80 달성), `gpt-4o-mini` 설정 0.766·0.785 (미달) | 12/08 공식 평가. 평가용 공고 20건, 설정마다 3회. 운영 모델을 평가 결과를 본 뒤 골라 낙관적일 수 있다 | [05 문서 5.3](docs/05_외부API_AI활용.md#53-공고-추출-평가용-20건) |
| D4 직무 비교 사람 검토 | 쌍 6개·문장 42개 중 지원됨 18, 부분 지원 24, 지원 안 됨 0 (12/11) | 새 GMS 키로 다시 돌린 결과 | [05 문서 5.6](docs/05_외부API_AI활용.md#56-d4-직무-비교-사람-검토-쌍-6개) |
| NF1301 사용자 편의성 | 빈 화면·로딩·입력 오류·권한 이동 등 9가지 상황 통과. 사람이 쓰는 시간(체크아웃 60초 목표)은 재지 않음 | 12/24 화면 자동 테스트, mock API | [최종 검증 기록 4.1](docs/09_최종_검증_기록.md#41-nf1301-사용자-편의성) · [측정 계획](docs/ares-0410/changes/2026-12-14-WT-03-NF1301-NF1302-측정-계획.md) |
| NF1302 가용성 | 화면 주소 42개를 360·768·1280px에서 열어 가로 넘침 0, 스크립트 오류 0. 로그인한 운영 화면의 측정은 하지 않음 | 12/24 `e7bc612`, mock API | [최종 검증 기록 4.2](docs/09_최종_검증_기록.md#42-nf1302-가용성) · 이전 측정 [12/08](docs/ares-0410/changes/2026-12-08-WT-03-NF1302-재측정.md)·[12/09](docs/ares-0410/changes/2026-12-09-WT-03-NF1302-헤더-포커스-재측정.md) |

- 요구사항 ID별 시나리오·기대 결과·실제 결과는 [최종 검증 기록](docs/09_최종_검증_기록.md)에 있다.
- 사용자 조사나 설문 수치는 이번 범위에 넣지 않았다.

### 9.2 12/23 운영 테스트

대상은 운영에 배포된 `2c7eb5f` 다. 팀이 따로 정리한 테스트 보고서를 요약했다.

- 범위: 운영 사이트는 비회원 화면만(PC·휴대폰 각 40개 주소, 모두 정상). 로그인 뒤 기능은 같은 버전을 새 빈 DB 로 개발 PC 에 띄워 확인했다.
- 결과: 잘못된 값 335건 중 서버 오류는 한 종류(3번), 남의 기록 접근은 404·403, 동시 10명에서 서버 오류 없음(응답 중앙값 62ms, 개발 PC), 360px 에서 데이터가 있는 화면 28곳에 가로 넘침·깨진 이미지 없음.
- 발견 4건(테스트 시점): 일정 "만들기" 더블클릭 시 2건 생성(중간), 커뮤니티 글 "등록"을 빠르게 두 번 누르면 2건 생성(중간), 경험 "한 일"에 아주 긴 글(한글 2.5만 자)을 넣으면 500(낮음), "사라져요"라고 안내하지만 임시저장이 남음(낮음). 네 건 모두 테스트 뒤에 코드를 고쳤다([기록](docs/ares-0410/changes/2026-12-23-WT-07-코드-리뷰와-운영-테스트-수정.md)). 고친 버전으로 운영에서 다시 확인하지는 않았다.
- 확인하지 않은 것: AI 의 실제 답(비용), 실시간 공고 내용·구글 로그인·GitHub 연결(개발 PC 에 키 없음), 운영에서의 메일 도착과 로그인 뒤 기능, 남의 일정 수정·삭제 차단.

## 10. 팀원별 느낀점

### 유예린

<details>
<summary>펼치기: 느낀점</summary>

11월 말에 도메인과 팀 구성이 갑자기 바뀌어 걱정이 많았습니다. 다른 팀에 비해 시간이 부족하다고 느껴 도메인을 급하게 정한 탓에, 초반에는 개발을 하면서도 우리가 만드는 것이 정확히 어떤 서비스인지 잘 그려지지 않았고, 그만큼 AI에 많이 의존했습니다. 하지만 셋이 각자 잘하는 일과 해 보고 싶은 역할을 맡아 진행하면서 서로 부족한 부분을 채워 주다 보니, 서비스의 목적이 점점 분명해졌습니다. 목적이 분명해지자 AI를 쓰는 방식도 달라졌습니다. 나온 결과를 그대로 받기보다, 무엇을 만들지 먼저 정하고 결과가 우리 서비스에 맞는지 직접 확인하게 되었습니다. 개발 속도도 예상보다 빨라서, 나중에는 이 변화가 오히려 잘된 일이라고 느꼈습니다.

처음에는 제가 팀에 짐이 될까 걱정했습니다. 그래도 SSAFY 내에서 자율 프로젝트를 했던 경험을 살려 초기에 협업 및 개인 작업 환경을 직접 잘 구축해 둔 덕분에, 이후 작업을 효율적으로 할 수 있었습니다.

자율 프로젝트 때 다른 팀원이 맡았던 구글 로그인과 달력 등을 이번에는 직접 구현해 본 것도 좋은 경험이었습니다. 구글 로그인은 생각보다 과정이 복잡했지만, 그만큼 새로 배운 것이 많았습니다. 달력은 간단한 작업일 줄 알았는데, 디자인부터 사용자 편의성까지 신경 써야 할 부분이 생각보다 많아 특히 기억에 남습니다.

마지막 주에는 팀원 모두가 사용자 입장에서 QA를 했는데, 하나를 고치면 또 고칠 곳이 보이는 일이 끝없이 반복되었습니다. 꼼꼼한 성격이 단점이라고 느낀 적이 많았는데, QA를 하면서 장점이 될 수도 있겠다고 생각했습니다. 이러한 과정을 겪으며 개발 자체만큼이나 그 전후 단계인 기획과 QA에 시간을 아끼지 말아야 한다는 것을 배웠습니다.

</details>

### 이인지

<details>
<summary>펼치기: 느낀점</summary>

**혼자서는 맞던 코드도, 함께 놓으면 다시 확인해야 했습니다**

셋이 함께 개발하면서 GitHub Actions로 검사 규칙을 맞추고, GitHub 이슈로 버그를 관리하고, Jira로 할 일을 나눴습니다. 누가 무엇을 하는지 보이니 일이 겹치지 않았고, 같은 파일을 동시에 고치다 생기는 충돌도 줄었습니다. 그래도 합치고 나서야 드러나는 문제들이 있었습니다.

처음 겪은 것은 테스트였습니다. 관심 공고 기능을 팀 코드와 합치자, 제가 고치지도 않은 로그인 쪽 테스트가 127건 중 4건 실패했습니다. 이상하게도 하나씩 따로 돌리면 모두 통과했습니다. 살펴보니 제 테스트가 쓴 가짜 보안 토큰(csrf())이 여러 테스트가 함께 쓰는 환경을 바꿔 놓고 있었습니다. 서버가 실제로 내려준 쿠키를 쓰도록 고치자 전체 테스트가 통과했습니다. 내 코드만 통과한다고 끝난 것이 아니라는 것을 이때 배웠습니다.

사용자 두 명의 요청이 겹칠 때도 비슷했습니다. 팔로우는 잘 동작했지만, 누르는 순간 그 사람이 다른 창에서 탈퇴하면 탈퇴한 회원의 팔로우가 남을 수 있었습니다. AI 코드 리뷰가 짚어 준 문제였습니다. 회원인지 확인하는 때와 저장하는 때 사이에 틈이 있었던 것입니다. 그래서 두 회원의 정보를 먼저 잠그고 다시 확인한 뒤 저장하게 했습니다. 서로 동시에 팔로우해도 멈추지 않도록 잠그는 순서는 번호가 작은 회원부터로 정했습니다. 탈퇴를 일부러 중간에 멈춰 두는 테스트를 만들어, 고치기 전 코드는 실패하고 고친 코드는 통과하는 것도 확인했습니다.

첫 배포에서는 더 단순한 것을 놓쳤습니다. 서버에 올린 화면이 최신이 아니어서 보니, 제 컴퓨터의 코드가 팀 저장소보다 116커밋 뒤처져 있었습니다. 다시 올린 뒤에도 데이터베이스 구조는 예전 그대로였습니다. 조심하는 것만으로는 부족하다고 생각해, 팀 저장소의 코드로만 배포 파일을 만들고 서버가 3분마다 새 버전을 확인해 바꾸도록 자동화했습니다. 새 버전이 정상으로 뜨지 않으면 이전 버전으로 되돌아갑니다.

AI를 쓰면 모든 것이 쉽게 해결될 줄 알았습니다. 하지만 AI가 문제를 짚어 주어도 왜 생겼는지 이해하고 어떻게 고칠지 정하는 일은 저의 몫이었습니다. 무엇을 우리가 직접 결정할지, 팀이 함께 쓸 Claude 스킬과 규칙을 어떻게 둘지도 먼저 정해야 했습니다. AI를 쓴다고 협업이 줄어드는 것이 아니라, 더 꼼꼼히 계획하고 함께 확인해야 한다는 것을 배웠습니다. 앞으로도 제 코드가 돌아가는지에서 멈추지 않고, 다른 사람의 코드와 만났을 때도 괜찮은지 확인하는 개발자가 되겠습니다.

</details>

### 임주형

<details>
<summary>펼치기: 느낀점</summary>

**AI와 함께 만든 것도, 제가 설명할 수 있어야 제 것이었습니다**

이번 프로젝트에서 저는 AI와 데이터를 맡았습니다. AI와 함께 개발하니 기능은 생각보다 빨리 만들어졌습니다. 하지만 코드가 돌아간다고 해서 제가 그 기능을 잘 안다고 말할 수는 없었습니다. "왜 이렇게 동작하나요?"라는 질문에 답하지 못하면, 제가 만들었다고 말하기 어렵다고 느꼈습니다.

이 생각은 채용 공고에서 필요한 기술을 뽑는 AI 기능을 만들면서 분명해졌습니다. 첫 결과는 그럴듯해 보였지만 빠뜨린 기술이 많았습니다. 그래서 공고 10건에 직접 정답을 달고, AI가 무엇을 왜 놓치는지 살펴봤습니다. 한 줄에 여러 기술이 있으면 일부만 뽑거나, 괄호 안에 적힌 이름을 빠뜨리고 있었습니다.

원인을 알고 나니 고칠 방법도 보였습니다. 한 줄에 적힌 기술을 모두 뽑도록 프롬프트를 고치고, 자주 나오는 기술 67개 목록으로 빠진 것을 한 번 더 찾게 했습니다. 평가용 공고 20건으로 잰 F1 점수는 0.695에서 0.785로 올랐고, 같은 정답으로 모델을 비교해 바꾼 뒤에는 0.894가 되었습니다. 점수가 오른 것도 기뻤지만, 왜 올랐는지 단계별로 설명할 수 있게 된 것이 더 뿌듯했습니다.

AI는 만드는 시간을 줄여 주었지만, 이해까지 대신해 주지는 않았습니다. 앞으로도 AI를 적극적으로 활용하면서, 제가 만든 기능이 어떻게 동작하고 왜 그렇게 만들었는지 제 말로 설명할 수 있는 개발자가 되겠습니다.

</details>
