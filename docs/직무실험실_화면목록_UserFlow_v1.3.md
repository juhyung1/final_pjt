# Fitroute 화면 목록 · User Flow 초안 (v1.3)

> 작성일: 2026-11-30 · 기준: 명세서 요약 v1.3, API 명세 초안 v1.3, 통합명세서 12절
> 화면 담당은 요약 5~6장 기준. 12/01 확정 (A-01은 이인지로 이동), 12/02 회의에서 확인한다.

---

## 1. 화면 목록

권한: **공개** = 로그인 없이, **회원** = 로그인 필요, **운영자** = ADMIN만

### 1.1 회원 (이인지)

| 화면 ID | 화면명 | 경로 | 주요 기능 | 쓰는 API | 권한 |
|---|---|---|---|---|---|
| S-01 | 로그인 | `/login`, `/find-password`, `/reset-password` | 로그인, 가입으로 이동, 비밀번호 찾기·재설정 | `POST /auth/login`, `POST /auth/password/forgot`, `POST /auth/password/reset/check·reset` | 공개 |
| S-02 | 회원가입 | `/signup` | 이메일 인증, 가입 → 초기 프로필(선택) | `POST /auth/email/code·verify`, `POST /users`, `PUT /users/me/profile` | 공개 |
| S-03 | 마이페이지 | `/me` | 내 정보·관심 직무·실험 제약 수정, 비밀번호 변경, 로그아웃, 탈퇴 | `GET·PATCH·DELETE /users/me`, `PUT /users/me/password`, `GET·PUT /users/me/profile`, `PUT /users/me/interest-roles` | 회원 |
| S-04 | 공개 프로필 | `/users/:id` | 닉네임·공개 활동, 팔로우, 팔로워·팔로잉 목록 | `GET /users/{id}`, `POST·DELETE /users/{id}/follow`, `GET .../followers·followings` | 회원 |
| S-36 | 랜딩 (31개 밖) | `/welcome` | 서비스 소개 정적 화면. 비회원이 `/`로 오면 이 화면으로 보낸다. 공통 상단바·하단 없이 자기 헤더를 쓴다 | 없음 | 공개 |
| S-37 | 진행 기록 (31개 밖) | `/analysis/progress` | "직무 분석 / 진행 기록". 활동 기록·작업 선호 탭, 점마다 그날의 경험·회고. S-10 머리말·홈 바로가기·S-16에서 들어간다 | `GET /checkins`, `GET /experiences` | 회원 |
| S-38 | 알림 목록 (31개 밖, JL21) | `/notifications` | 오늘·이번 주로 묶은 알림 목록, "모두 읽음", 더 보기. 알림을 누르면 읽음 처리 뒤 해당 화면으로 간다. 알림 벨 패널의 "알림 전체 보기"로 들어간다 | `GET /notifications`, `PATCH /notifications/{id}/read`·`read-all` | 회원 |

### 1.2 기록·분석·실험 (유예린)

| 화면 ID | 화면명 | 경로 | 주요 기능 | 쓰는 API | 권한 |
|---|---|---|---|---|---|
| S-05 | 홈 | `/` | 오늘의 경험 기록 카드, 최근 기록, 진행 중 실험, 회고할 실험, 저장 공고, 안내 문구 | `GET /home` | 회원 |
| S-06 | 경험 기록 목록 | `/experiences` | 날짜·종류·역량 필터, 페이지 이동 | `GET /experiences` | 회원 |
| S-07 | 경험 기록 작성·수정 | `/experiences/new`, `/experiences/:id/edit` | 날짜·종류·한 일·링크, 역량 태그(선택)·수준, 1분 체크아웃(새 기록만) | `POST·PATCH /experiences`, `GET /competencies`, `POST /checkins`, `GET /job-roles` | 회원 |
| S-08 | 경험 기록 상세 | `/experiences/:id` | 기록·태그·체크아웃 보기, 삭제, 체크아웃 추가 | `GET·DELETE /experiences/{id}`, `GET /checkins` | 회원 |
| S-09 | 1분 체크아웃 (모달) | S-08에서 열기 | 경위·몰입도·다시 하고 싶은 정도·관련 직무(필수), 어려웠던 이유(선택) | `POST·PATCH·DELETE /checkins` | 회원 |
| S-10 | 직무 분석 (4분면) | `/analysis` | 4분면·표 보기, 점수·근거 수·보류 이유, 재분석, AI 브리핑 | `GET /analyses/latest`, `POST /analyses`, `POST·GET /ai-jobs` | 회원 |
| S-11 | 근거 상세 (패널) | S-10에서 직무 선택 | 두 축 값·기간·근거 목록 → 기록으로 이동, 다음 질문 | `GET /analyses/{id}/roles/{jobRoleId}/evidence` | 회원 |
| S-12 | AI 실험 제안 | `/experiments/proposals` | 제안 1~2개 검토, 수정 후 수락 | `POST·GET /ai-jobs`, `GET /experiment-proposals`, `POST .../accept` | 회원 |
| S-13 | 실험 목록 | `/experiments` | 상태별 목록, 직접 작성 | `GET·POST /experiments` | 회원 |
| S-14 | 실험 상세 | `/experiments/:id` | 계획 보기·수정·삭제, 시작·중단 | `GET·PATCH·DELETE /experiments/{id}`, `PATCH .../status` | 회원 |
| S-15 | 회고 작성 | `/experiments/:id/retro` | 실제 수행·결과물·난점·다시 하고 싶은 정도 → 완료 | `PUT .../retrospective`, `POST /ai-jobs`(RETRO) | 회원 |
| S-16 | 전후 비교 | `/experiments/:id/compare` | 두 축 변화, 새 근거, 4분면 변화 | `GET /analyses/compare` | 회원 |

| S-28 | 역할 희망 카드 (여유 시) | `/cards` | 직무 1~2개·완료 실험 1건 고르기, 두 축 숫자·막대 카드, 닉네임 선택, 인쇄 | `GET /analyses/latest`, `GET /experiments` | 회원 |

### 1.3 직무·공고 (유예린)

| 화면 ID | 화면명 | 경로 | 주요 기능 | 쓰는 API | 권한 |
|---|---|---|---|---|---|
| S-17 | 직무 목록 | `/jobs` | 직무 4종 비교·검색 | `GET /job-roles` | 공개 |
| S-18 | 직무 상세 | `/jobs/:id` | 하는 일·핵심 역량·예시 작업·출처, 기준선 대비 내 기록 | `GET /job-roles/{id}`, `GET .../baseline` | 공개 (기준선은 회원) |
| S-19 | 공고 검색 | `/postings` | 탭: 등록 공고 / 실시간 공공기관. 등록: 직무·키워드·기술·필수/우대·경력·내 공백 역량 필터, 정렬 마감 임박순(기본)·추천순(로그인 시), 마감 포함 토글. 실시간: 키워드 + 추천 키워드 버튼 (실시간 목록은 추천순 안 씀) | `GET /postings`, `GET /postings/live`, `GET /skills` | 공개 |
| S-20 | 공고 상세 | `/postings/:id` | 요구 역량(필수·우대 2열)·인용 문장·원문 링크, 스크랩, AI 공고 도우미(요약·공백 역량·예상 면접 질문·"자소서 초안 만들기" 버튼) | `GET /postings/{id}`, `POST /scraps`, `POST /ai-jobs` (POSTING_HELPER). 도우미에서 S-35로 이동 | 공개 (스크랩은 회원) |
| S-21 | 관심 공고 · 지원 현황 탭 | `/scraps` (`?tab=applications`) | 삭제, 마감 표시. 지원 현황 탭(JL19): 상태별 거르기·쪽 이동 | `GET·PATCH·DELETE /scraps`, `GET /applications` | 회원 |
| S-22 | 경험 공백 분석 | `/jobs/:id/gap` | 근거 있는 역량 / 기록 없는 요구 역량, 공고 수·비율 | `GET /postings/gap` | 회원 |
| S-33 | GitHub 연결 (여유 시) | `/github` | 연결 상태(연결 안 됨 / 연결됨 + 로그인 이름)·연결·해제 버튼, 승인 결과 띠(`?result=`), "토큰은 저장하지 않아요. 공개 정보만 읽어요." 안내, 해제 확인창. 키가 없으면 버튼이 꺼진다. 진입 링크는 아직 없다 | `GET /github/connection`, `POST /github/connection/start`, `DELETE /github/connection` (승인 뒤 서버가 `GET /api/github/callback`에서 `/github?result=…`로 이동시킴) | 회원 |
| S-34 | 내 일정 (여유 시) | `/schedules` | 달 단위 날짜별 일정 목록(이전·다음·이번 달), 일정 등록·수정·삭제, 공고 연결(선택). 진입은 S-21 "내 일정 보기" 링크 | `GET·POST /schedules`, `PATCH·DELETE /schedules/{id}`, 공고 선택지 `GET /applications`·`GET /scraps` | 회원 |
| S-35 | 자소서 초안·첨삭 (여유 시) | `/postings/:id/cover-letter` | 문항(최대 3개)·글자 수 제한 입력, 초안 탭(문단별 근거 경험·공고 요구, 복사)·첨삭 탭(빠진 요구·근거 없는 주장·고칠 제안) | `POST /ai-jobs` (COVER_DRAFT·COVER_REVIEW), `GET /ai-jobs/{id}`, `GET /postings/{id}` | 회원 |
| S-39 | 직무 비교 (31개 밖, D4, 번호 후보) | `/jobs/compare?a=&b=` | 직무 두 개를 하는 일·필요한 역량·공고가 요구하는 것으로 견준다. 문장마다 근거 칩, 누르면 원문. 비회원은 로그인 안내. S-17의 "직무 비교"로 들어간다 | `POST /ai-jobs`(`feature=JOB_COMPARE`), `GET /ai-jobs/{id}` | 회원 |

### 1.4 커뮤니티·챌린지

| 화면 ID | 화면명 | 경로 | 주요 기능 | 쓰는 API | 권한 | 담당 |
|---|---|---|---|---|---|---|
| S-23 | 게시판 목록 | `/community?board=` | 탭: 실험 후기·멘토 Q&A·자유, 직무 필터, 검색 | `GET /posts` | 공개 | 이인지 |
| S-24 | 게시글 상세 | `/community/:id` | 본문, 댓글 작성·수정·삭제, 멘토 표시 | `GET·DELETE /posts/{id}`, `/posts/{id}/comments`, `/comments/{id}` | 공개 (작성은 회원) | 이인지 |
| S-25 | 게시글 작성·수정 | `/community/new`, `/community/:id/edit` | 게시판 선택, 후기면 직무 필수, 익명, 회고에서 불러오기 | `POST·PATCH /posts` | 회원 | 이인지 (후기 부분은 유예린과 공동) |
| S-26 | 챌린지 목록 | `/experiments/challenges` (12/04 `/community/challenges`로 이동, 12/07 실험실 아래로 이동 확정) | 진행 중 챌린지 | `GET /challenges` | 회원 | 유예린 |
| S-27 | 챌린지 상세 | `/experiments/challenges/:id` (12/04 `/community/challenges/:id`로 이동, 12/07 실험실 아래로 이동 확정) | 참여·취소, 체크아웃·실험으로 인증, 달성도 | `GET /challenges/{id}`, `/participation`, `/certifications` | 회원 | 유예린 |

### 1.5 운영자 (A-01 이인지 · A-02~A-04 임주형)

| 화면 ID | 화면명 | 경로 | 주요 기능 | 쓰는 API |
|---|---|---|---|---|
| A-01 | 공고 관리 | `/admin/postings` | 공고 등록·수정·삭제, 조정용·평가용 구분, AI 추출 실행 | `/admin/postings`, `POST .../extract` |
| A-02 | 추출 검수 | `/admin/requirements` | AI 추출 결과 승인·수정·제외 | `GET·PATCH /admin/requirements` |
| A-03 | 챌린지 등록 | `/admin/challenges` | 챌린지 등록(이미지)·삭제 | `POST·DELETE /challenges` |
| A-04 | 회원 권한 | `/admin/users` | MENTOR 부여·회수 | `PATCH /admin/users/{id}/role` |

### 1.6 화면 수

| 담당 | 화면 | 수 |
|---|---|---|
| 유예린 | S-05~S-22, S-26, S-27 (+S-25 후기 부분) | 20 |
| 이인지 | S-01~S-04, S-23~S-25, A-01 | 8 |
| 임주형 | A-02~A-04 | 3 |

- 총 31개 (회원 27 + 운영자 4)
- 유예린 쪽이 가장 많다. 모달·패널(S-09, S-11)은 단독 페이지보다 가볍다.
- A-01은 12/01에 임주형에서 이인지로 옮겼다 (JL18 API 담당과 맞춤).
- 여유 시 화면 S-28 역할 희망 카드(`/cards`, 회원, 유예린, JL17)는 31개에 세지 않는다. 12/03에 A안(저장 없이 인쇄·캡처)을 정해 만들었고, 포함하면 32개(유예린 21)다. B안의 S-29는 아직 없다.
- 여유 시 화면 S-30 팀(`/team`, 회원, 유예린, JL11)도 31개에 세지 않는다. 12/04에 A안(초대 코드·경험 공유·피드백·채택)을 만들었다. 포함하면 33개(유예린 22)다. 진입은 S-03의 "내 팀" 링크이고 S-08에 팀 공유 카드가 더해졌다.
- 여유 시 화면 S-31 공유 관리(`/shares`, 회원)와 S-32 공유 결과 보기(`/shared/:token`, 비회원 포함)(둘 다 유예린, JL15)도 31개에 세지 않는다. 12/05에 만들었고 S-10에 "멘토에게 공유" 모달이 더해졌다. 포함하면 35개다(S-28·S-30·S-31·S-32가 여유 시 화면, 유예린 24). S-32는 로그인 없이 열리는 유일한 읽기 전용 화면이다.
- 여유 시 화면 S-34 내 일정(`/schedules`, 회원, 유예린, JL20)을 12/04에 계획으로 더했고 12/05에 만들었다. 31개에는 세지 않는다. 포함하면 36개(유예린 25)다. 진입은 S-21의 "내 일정 보기" 링크이고 GNB 링크는 없다. S-33 GitHub 연결은 다음 줄에 있다. 공고 상세 S-20의 오른쪽 '내 공고 관리'(지원 상태·메모, JL19)는 12/05에 만들었다.
- 여유 시 화면 S-33 GitHub 연결(`/github`, 회원, 유예린, JL16b)도 31개에 세지 않는다. 12/05에 만들었다. 포함하면 37개(유예린 26)다. 진입 링크(S-03 마이페이지·GNB)는 이인지 화면이라 아직 없다. 토큰은 저장하지 않고 공개 정보(로그인 이름)만 읽는다.
- 여유 시 화면 S-35 자소서 초안·첨삭(`/postings/:id/cover-letter`, 회원, 임주형, C1·C2)도 31개에 세지 않는다. 12/04 회의 결정으로 더했고, 진입은 S-20 AI 공고 도우미의 "자소서 초안 만들기" 버튼이다. 포함하면 38개다(S-33 GitHub 연결·S-34 내 일정을 12/05에 만들어 이미 센 수다). 번호는 S-34가 내 일정(계획)이라 비어 있는 S-35로 정했다. 설계는 [결정 기록](juhyung1/decisions/2026-12-04-C1C2-자소서-초안-첨삭.md)에 있다.
- 12/08에 번호를 정한 화면 3개(코드에 먼저 생겼다, 이인지)는 31개에 세지 않는다: S-36 랜딩(`/welcome`, 공개, 비회원이 `/`로 오면 보낸다), S-37 진행 기록(`/analysis/progress`, 회원, S-10·홈·S-16에서 들어간다), S-38 알림 목록(`/notifications`, 회원, JL21, 알림 벨 패널에서 들어간다). 위 1.1 표에 있다. 포함하면 41개다(이인지 +3). 없는 경로 안내 화면은 화면 ID를 두지 않는다(12/02 결정).
- 12/10에 번호를 정한 화면 1개(D4 직무 비교, 유예린)도 31개에 세지 않는다: S-39 직무 비교(`/jobs/compare?a=&b=`, 회원, S-17의 "직무 비교"로 들어간다). 번호는 후보다. 포함하면 42개다(유예린 +1).
- 31개·분배는 확정했다 (12/03 W0-08b 팀 합의). 디자인 고정일은 12/05다 (이인지가 정함. Figma 와이어프레임은 12/04 마감).

---

## 2. 공통 레이아웃

- **상단 메뉴:** 홈 · 경험 기록 · 직무 분석(직무 목록·역할 카드 포함) · 실험실 · 채용 공고(관심 공고·내 일정 포함) · 커뮤니티. 마이페이지·내 일정·팀·공유 관리·GitHub 연결은 오른쪽 "내 계정" 메뉴에서 들어간다. 챌린지는 실험 안(`/experiments/challenges`)에 있고, 커뮤니티는 펼침 없이 게시판으로 바로 간다
- **운영자:** ADMIN이면 상단 메뉴에 "운영" 추가 → A-01~A-04
- **알림 벨 (12/06 구현):** 헤더 오른쪽에 알림 벨과 알림 패널이 있고, 패널에서 `/notifications` 목록 화면(S-38)으로 간다. API는 [명세 2.15절](직무실험실_API명세_초안_v1.3.md). 12/04 회의에서 넣기로 한 사이트 기능이다.
- **라우터 가드:** 회원 화면에서 401이면 S-01로 이동하고, 로그인 후 원래 화면으로 돌아온다. 운영자 화면에서 403이면 홈으로 보낸다.
- **AI 영역 상태:** 요청 중 / 완료 / 실패·재시도. 실패해도 규칙 점수는 그대로 보여 준다.

---

## 3. User Flow

### 3.1 첫 방문

```mermaid
flowchart LR
  A[S-02 회원가입] --> B[초기 프로필<br/>가용 시간·탐색 목표]
  B --> C[S-05 홈<br/>첫 경험 작성 안내]
  C --> D[S-07 경험 기록 작성<br/>+ 1분 체크아웃]
  D --> F[S-10 직무 분석<br/>근거 부족 → 다음 질문]
  F --> G[S-12 AI 실험 제안]
  G --> H[S-14 실험 상세<br/>계획 등록]
```

- S-05 홈: 첫 로그인 뒤 온보딩 모달 4단계가 홈 위에 뜬다(화면 번호 없음, 라우트 없음).

### 3.2 재방문 (핵심 루프 · 발표 시연 흐름)

```mermaid
flowchart LR
  A[S-01 로그인] --> B[S-05 홈<br/>진행 중 실험]
  B --> C[S-14 실험 상세<br/>완료하기]
  C --> D[S-15 회고 작성]
  D --> E[재분석 자동 요청]
  E --> F[S-16 전후 비교]
  F --> G[S-10 직무 분석<br/>4분면 변화]
  G --> H[S-12 다음 실험 제안]
  D -.후기 공유.-> I[S-25 게시글 작성]
```

### 3.3 공고 탐색

```mermaid
flowchart LR
  A[S-17 직무 목록] --> B[S-18 직무 상세]
  B --> C[S-22 경험 공백 분석]
  B --> D[S-19 공고 검색]
  D --> E[S-20 공고 상세]
  E --> F[S-21 관심 공고]
  C --> G[S-12 AI 실험 제안<br/>부족한 역량 채우기]
```

### 3.4 근거 확인

```mermaid
flowchart LR
  A[S-10 직무 분석] --> B[S-11 근거 상세]
  B --> C[S-08 경험 기록 상세]
  C --> D[S-07 수정]
  D --> E[분석 STALE 표시<br/>재분석 버튼]
  E --> A
```

### 3.5 운영자

```mermaid
flowchart LR
  A[A-01 공고 등록] --> B[AI 추출 실행]
  B --> C[A-02 추출 검수<br/>승인·수정·제외]
  C --> D[S-20 공고 상세에<br/>승인된 요구 역량 노출]
```
