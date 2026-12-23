# Fitroute API 명세 초안 (v1.3)

> 작성일: 2026-11-30 · 기준: 통합명세서 v1.2 16.2~16.4절, ERD 초안 v1.3, 명세서 요약 v1.3
> 11/30 승인 (응답 모양 확정), 12/02 회의에서 확인한다. Swagger(springdoc)와 경로·응답 코드를 맞춘다.

---

## 1. 공통 규약

### 1.1 기본

| 항목 | 규칙 |
|---|---|
| 기본 경로 | `/api` |
| 형식 | JSON, UTF-8. 날짜는 `YYYY-MM-DD`, 일시는 ISO-8601(`Asia/Seoul`) |
| 필드 이름 | JSON은 camelCase, DB는 snake_case. MyBatis `mapUnderscoreToCamelCase=true` |
| ID | 숫자(bigint) 그대로 보낸다 |
| 인증 | Spring Security 세션(`JSESSIONID` 쿠키). Axios는 `withCredentials: true` |
| CSRF | `CookieCsrfTokenRepository`. 쿠키 `XSRF-TOKEN` → 헤더 `X-XSRF-TOKEN`. GET 외 모든 요청에 필요 |
| 권한 | `USER` · `MENTOR` · `ADMIN`. `/api/admin/**`는 ADMIN만 |
| 마감 여부 `expired` | 마감일이 서울 기준 오늘보다 이전이면 `true`. 오늘 마감·마감일 없음은 `false`. 공고 목록·상세, 홈 `savedPostings`, 스크랩이 같은 규칙이고 마감 공고 숨김·정렬(`PostingMapper`)도 같은 기준이다. 스크랩·홈은 저장할 때 복사한 마감일로 판단한다 (12/03) |

### 1.2 성공 응답

- 감싸지 않고 리소스를 그대로 돌려준다.
- 목록은 페이지 형식으로 돌려준다. 예외는 챌린지 목록(`GET /api/challenges`) 하나로, 건수가 적어 페이지 없이 배열로 돌려준다 (12/03 W0-08b 팀 합의, 코드 유지). 홈은 영역별 배열을 한 객체에 담는다(2.9).

```json
{
  "content": [ { "id": 1 } ],
  "page": 0,
  "size": 20,
  "totalElements": 57
}
```

- 쿼리: `?page=0&size=20&sort=doneDate,desc`

### 1.3 오류 응답

```json
{
  "code": "EXPERIENCE_NOT_FOUND",
  "message": "경험 기록을 찾을 수 없어요.",
  "fieldErrors": [ { "field": "task", "reason": "필수값" } ],
  "requestId": "a1b2c3"
}
```

### 1.4 상태 코드

| 코드 | 쓰는 곳 |
|---|---|
| 200 | 조회·수정 성공 |
| 201 | 생성 성공. `Location` 헤더는 대상 URL이 있을 때만 넣는다(화면은 응답 본문의 `id`를 쓴다) (12/03 W0-08b 팀 합의, 코드 유지) |
| 202 | AI 작업 접수 |
| 204 | 본문 없는 삭제 |
| 400 | 입력 오류 |
| 401 | 로그인 안 함·세션 만료 |
| 403 | 권한 부족 (운영자 전용 등) |
| 404 | 없는 자원, **타인의 비공개 자원** (존재 여부를 숨긴다) |
| 410 | 만료된 공유 링크, 근거가 지워진 공유 (JL15 `SHARE_EXPIRED`·`SHARE_UNAVAILABLE`, 2.14) |
| 409 | 상태 충돌, 중복 (아이디 중복, 중복 스크랩·팔로우·참여) |
| 429 | AI 호출 한도 초과 |

### 1.5 중복 요청 방지

- 분석 요청, AI 요청, 실험 수락은 헤더 `Idempotency-Key`를 보낸다. 화면은 UUID를 쓰지만 서버는 형식을 검사하지 않는다. AI 요청·실험 수락은 1~200자가 아니면(빈 값 포함) 400 `INVALID_IDEMPOTENCY_KEY`다. 헤더가 없으면 AI 요청은 서버가 키를 만들고, 실험 수락은 키 없이도 제안 하나에 실험 하나만 생긴다(`experiment.proposal_id` UNIQUE). 분석 요청은 헤더가 없거나 비어 있으면 중복 방지 없이 새로 만든다. (12/05 WT-01 사전 실행에서 서버 동작과 맞춤)
- 같은 키로 다시 오면 처음 결과를 그대로 돌려준다.

---

## 2. 엔드포인트 목록

담당은 **API 담당**이다. 화면은 대부분 유예린이 맡는다(요약 4절).

### 2.1 인증·회원 (이인지)

| 기능 ID | 메서드 | 경로 | 요청 | 응답 | 권한 |
|---|---|---|---|---|---|
| F1310 | POST | `/api/auth/login` | loginId(이메일 또는 예전 아이디, 100자 이하), password | 200 `{id, loginId, nickname, role, onboardingSeen}` / 400 `VALIDATION_FAILED` / 401 `INVALID_CREDENTIALS` / 429 `LOGIN_LIMIT`(한 접속 주소에서 같은 아이디로 10분에 10번, 또는 한 접속 주소에서 한 시간에 60번 실패) (12/23, [변경 기록](ares-0410/changes/2026-12-23-WT-07-코드-리뷰와-운영-테스트-수정.md)) | 공개 |
| F1310 | POST | `/api/auth/logout` | - | 204 (세션이 없어도 204) | 누구나(멱등, 비로그인도 204, CSRF 필요) |
| F1310 | GET | `/api/auth/google/start?mode=login\|reauth&redirect=` | - | 302 구글 승인 화면(키 없으면 `/login?oauth=error&reason=NOT_CONFIGURED`) | 공개(reauth 는 구글 가입 회원) |
| F1310 | GET | `/api/auth/google/callback` | code, state, error | 302 돌아갈 화면 / `/signup/google` / `/me?reauth=google` / `…?oauth=error&reason=…` | 공개(구글이 부름) |
| F1310 | GET | `/api/auth/google/pending` | - | 200 `{email}` / 404 `NO_GOOGLE_SIGNUP` | 공개(가입 대기 세션) |
| F1310 | POST | `/api/auth/google/signup` | nickname, agreeTerms, agreePrivacy | 201 `{user, redirect}` / 400 `TERMS_NOT_AGREED` / 404 `NO_GOOGLE_SIGNUP` / 409 `NICKNAME_DUPLICATE`·`GOOGLE_ALREADY_REGISTERED` | 공개(CSRF 필요) |
| F1310 | GET | `/api/auth/me` | - | 200 `{id, loginId, nickname, role, onboardingSeen}` (`onboardingSeen`: 첫 둘러보기를 봤는지, 12/21) / 비회원은 200 + 빈 본문(401 아님, 회의 D-20) | 공개 |
| F1310 | GET | `/api/auth/csrf` | - | 204 (CSRF 쿠키 발급) | 공개 |
| F1306 | POST | `/api/auth/email/code` | email | 200 `{cooldownSeconds}` / 400 `INVALID_EMAIL` / 409 `LOGIN_ID_DUPLICATE`(이미 쓰는 주소: 메일·번호 없음, `fieldErrors`에 `email`, 12/22) / 429 `MAIL_COOLDOWN`·`MAIL_LIMIT` / 503 `MAIL_NOT_CONFIGURED`·`MAIL_SEND_FAILED` | 공개(CSRF 필요) |
| F1306 | POST | `/api/auth/email/verify` | email, code | 204 (확인한 주소를 세션에 30분) / 400 `CODE_INVALID`·`CODE_EXPIRED`·`CODE_MISMATCH`·`CODE_ATTEMPTS_EXCEEDED` | 공개(CSRF 필요) |
| F1306 | POST | `/api/auth/nickname/check` | nickname(50자 이하) | 200 `{available}` / 400 `VALIDATION_FAILED` / 429 `MAIL_LIMIT`(접속 주소마다 1시간 60번, 메일 한도와 따로 셈) | 공개(CSRF 필요) |
| F1306 | POST | `/api/users` | loginId(이메일), password, nickname, agreeTerms, agreePrivacy | 201 `{id, loginId, nickname, role}` / 400 `VALIDATION_FAILED`·`TERMS_NOT_AGREED`·`INVALID_EMAIL`·`EMAIL_NOT_VERIFIED`·`INVALID_PASSWORD` / 409 `LOGIN_ID_DUPLICATE`·`NICKNAME_DUPLICATE` | 공개(인증한 세션) |
| F1310 | POST | `/api/auth/password/forgot` | email | 200 `{cooldownSeconds}` (가입 여부와 무관하게 같음. 메일의 재설정 링크는 10분 동안 한 번, 12/23) / 400 `INVALID_EMAIL` / 429 `MAIL_COOLDOWN`·`MAIL_LIMIT` / 503 `MAIL_NOT_CONFIGURED` | 공개(CSRF 필요) |
| F1310 | POST | `/api/auth/password/reset/check` | token | 204 / 400 `INVALID_RESET_TOKEN` | 공개(CSRF 필요) |
| F1310 | POST | `/api/auth/password/reset` | token, password | 204 (그 회원의 로그인 세션을 모두 끊음) / 400 `INVALID_RESET_TOKEN`·`VALIDATION_FAILED` | 공개(CSRF 필요) |
| F1308 | PUT | `/api/users/me/password` | currentPassword, newPassword | 204 (지금 세션은 유지, 다른 세션은 끊음) / 400 `CURRENT_PASSWORD_MISMATCH`·`VALIDATION_FAILED` / 403 `PASSWORD_NOT_SUPPORTED`(구글 가입) / 401 | 로그인 |
| F1308 | POST | `/api/users/me/password/check` | currentPassword | 204 (맞음) / 400 `CURRENT_PASSWORD_MISMATCH`·`VALIDATION_FAILED` / 403 `PASSWORD_NOT_SUPPORTED`(구글 가입) / 401 / 429 `PASSWORD_CHECK_LIMIT`(10분 안에 10번 틀림) (12/23, [변경 기록](ares-0410/changes/2026-12-23-WT-07-QA-4차.md)) | 로그인 |
| F1307 | GET | `/api/users/me` | - | 200 `{id, loginId, nickname, role, jobRoleIds, loginType, email}` (`loginType` PASSWORD·GOOGLE, `email`은 본인에게만. 예전 아이디 회원은 null) | 로그인 |
| F1308 | PATCH | `/api/users/me` | nickname? | 200 (`GET /api/users/me`와 같은 모양) / 400 `VALIDATION_FAILED`·`INVALID_NICKNAME` / 409 `NICKNAME_DUPLICATE` | 로그인 |
| F1309 | DELETE | `/api/users/me` | password(구글 가입 회원은 비움) | 204 (비활성화 + 세션 만료) / 400 `VALIDATION_FAILED`·`INVALID_PASSWORD`·`REAUTH_REQUIRED`(구글 회원이 5분 안 재인증 없음) | 로그인 |
| F1306·F1308 | GET·PUT | `/api/users/me/profile` | weeklyMinutes, exploreGoal, projectName, projectEndDate, currentRole | 200 (요청과 같은 5개 필드) / 400 `VALIDATION_FAILED`·`INVALID_EXPLORE_GOAL` | 로그인 |
| F1308 | PUT | `/api/users/me/onboarding` | - (본문 없음) | 200 `{onboardingSeen: true}` / 401 `UNAUTHORIZED` / 403 CSRF. 첫 둘러보기(온보딩)를 봤다고 계정에 남긴다(`users.onboarding_seen_at`). 멱등: 여러 번 불러도 같고 처음 본 시각은 안 바뀐다 (12/21, [작업 기록](inji0212/changes/2026-12-21-로그인-전용-접근과-온보딩-계정-저장.md)) | 로그인 |
| F1308 | PUT | `/api/users/me/interest-roles` | jobRoleIds[] | 200 (`GET /api/users/me`와 같은 모양) / 400 `INVALID_JOB_ROLES` | 로그인 |
| F1307·F1311 | GET | `/api/users/{id}` | - | 200 `{id, nickname, me, following, followerCount, followingCount, mentor, interestRoles, activities:[{id, title, boardType, createdAt}]}` (공개 프로필. 12/23에 `mentor`·`interestRoles`(직무 이름)·`boardType`·`createdAt` 추가. `me`·`following`은 S-04 버튼용 제안 필드명) / 404 `USER_NOT_FOUND`(없는 회원·탈퇴 회원) | 로그인 |
| 운영 | GET | `/api/admin/users?keyword=&page=&size=` | - | 200 페이지 | ADMIN |
| 운영 | PATCH | `/api/admin/users/{id}/role` | role | 200 회원 한 줄 | ADMIN |
| 운영 | GET | `/api/admin/dashboard` | - | 200 `{date, totalUsers, newUsersToday, activeUsersToday, aiToday, dailyCalls, todo}` 숫자만, 한국 날짜 기준 | ADMIN |
| 운영 | GET | `/api/admin/settings/assistant` | - | 200 `{enabled, keyConfigured, active}` 챗봇 스위치 | ADMIN |
| 운영 | PUT | `/api/admin/settings/assistant` | enabled | 200 위와 같은 모양. `enabled`가 없으면 400 `INVALID_ENABLED` | ADMIN |

- 구글 로그인(12/21): 흐름·실패·결정 근거는 [구글 로그인 기록](ares-0410/changes/2026-12-21-WT-07-구글-로그인.md).
- 이메일 가입·비밀번호 찾기(12/22): 새 가입의 로그인 ID 는 이메일이다. 흐름·제한 값·결정 근거는 [결정 기록](ares-0410/decisions/2026-12-22-WT-07-이메일-가입과-비밀번호-찾기.md). 아이디 중복 확인 `GET /api/users/check-login-id` 는 없앴다.
- 가입 중복 확인(12/23): 이미 쓰는 주소는 번호를 요청할 때 409 로 알린다(탈퇴 회원 아이디, 구글 가입 회원의 구글 이메일 포함. 탈퇴한 구글 회원의 이메일은 남기지 않아 빠진다). 닉네임 확인은 아래 가입의 409 `NICKNAME_DUPLICATE`와 같은 규칙이며 미리 보는 것일 뿐이라 최종 검사는 가입 요청이 한다. [변경 기록](ares-0410/changes/2026-12-23-WT-07-가입-중복-확인과-랜딩-이동.md).

회원 API 규칙과 오류 (12/03 W0-08b 대조, `AuthController`·`AccountService`·`UserController`·`WithdrawalService` 기준):

- `VALIDATION_FAILED`(400, `fieldErrors`에 필드 이름)는 요청 본문의 길이·필수 검사다. 가입: 네 값 모두 필수, `loginId`는 이메일 주소(100자 이하, 앞뒤 공백을 떼고 소문자로 저장), `password`는 8~20자이고 영어(대소문자 무관, 12/22 완화)·숫자·특수문자를 하나 이상씩 넣어야 하며 공백 뺀 ASCII 글자(영문·숫자·특수문자 `! " # $ % & ' ( ) * + , - . / : ; < = > ? @ [ \ ] ^ _ ` { | } ~` 32개)만 쓴다(12/21 QA 3차, 한글·공백·이모지는 거절, 어기면 `fieldErrors`에 `password`로 규칙 전체 문구를 준다), 나머지 50자 이하. 이 비밀번호 규칙은 새 비밀번호를 정할 때(가입·변경·재설정)만 건다: 규칙 전에 가입한 회원(21자 이상, 대문자·특수문자 없음 등)도 아래 로그인·탈퇴 규칙 그대로 로그인·탈퇴한다(비밀번호는 해시로만 저장돼 규칙을 소급할 수 없다). 로그인: 둘 다 필수, `loginId` 100자·`password` 72자 이하. 이메일은 대소문자를 구분하지 않는다. 탈퇴: `password` 필수·72자 이하. 수정: `nickname` 1~50자(학습 단계 `learningStage`는 12/23에 없앴다. 보내도 무시한다). 프로필: `weeklyMinutes` 0 이상, `projectName` 255자·`currentRole` 100자 이하.
- 가입: 400 `INVALID_PASSWORD`는 비밀번호가 UTF-8 기준 72바이트를 넘을 때다(BCrypt 한도 안전장치). 12/21 QA 3차부터 가입 비밀번호는 공백 뺀 ASCII 20자 이하라 20바이트를 넘지 못하므로, 이 코드는 `VALIDATION_FAILED` 검사를 거친 가입 요청에서는 나오지 않는다(길이·글자 규칙 위반은 400 `VALIDATION_FAILED`다). 409 `LOGIN_ID_DUPLICATE`는 같은 아이디가 이미 있을 때다(탈퇴 회원 아이디 포함). 409 `NICKNAME_DUPLICATE`(12/21)는 탈퇴하지 않은 다른 회원이 같은 닉네임을 쓸 때다(앞뒤 공백·대소문자 무시, "탈퇴한 사용자"는 늘 막음, `fieldErrors`에 `nickname`). 변경(F1308)은 공백을 뗀 값이 지금 닉네임과 같으면 검사하지 않는다(검사 전부터 겹친 회원도 다른 칸을 저장할 수 있다). 아이디와 닉네임이 모두 겹치면 아이디 중복을 먼저 알린다. 닉네임 변경(`PATCH /api/users/me`)도 같은 규칙이고 자기 닉네임은 그대로 보내도 된다. 닉네임은 앞뒤 공백을 떼고 저장한다. 성공하면 `Location: /api/users/{id}`.
- 로그인: 401 `INVALID_CREDENTIALS`는 없는 아이디·탈퇴 회원·비밀번호 불일치·72바이트 초과를 구분하지 않고 같은 코드로 준다(아이디가 있는지 알려 주지 않기 위해).
- 로그아웃: Spring Security `LogoutFilter`가 권한 검사 전에 처리해 세션이 없어도 204다(지울 세션이 없을 뿐 결과가 같다). `JSESSIONID` 쿠키를 지운다. POST라 CSRF 헤더는 필요하다(없으면 403).
- 수정(PATCH `/me`): 보낸 필드만 바꾼다. 400 `INVALID_NICKNAME`은 `nickname`이 공백뿐일 때다(빈 문자열은 `VALIDATION_FAILED`).
- 탈퇴: 400 `INVALID_PASSWORD`는 비밀번호가 틀리거나 72바이트를 넘을 때다. 비밀번호가 틀려도 401이 아니라 400으로 유지한다(로그인한 상태의 입력 확인이고, 401은 화면이 로그인 화면으로 보내는 신호라서. 12/03 W0-08b 팀 합의).
- 프로필(PUT): 다섯 필드를 모두 바꾼다. 안 보낸 필드는 null로 저장된다. `exploreGoal`은 `BROAD`·`COMPARE`·`PREPARE`(대소문자 구분) 또는 null이다. 화면(S-02·S-03)은 이 세 값을 고르는 선택칸이다. 빈 문자열·공백은 null로 저장한다. 그 밖의 값은 400 `INVALID_EXPLORE_GOAL`이고 아무것도 저장하지 않는다 (12/03, ERD `user_profile.explore_goal`).
- 관심 직무(PUT): 목록 전체를 바꾼다. 빈 배열이면 모두 지운다. 400 `INVALID_JOB_ROLES`는 `jobRoleIds`가 없거나, 없는 직무·null·중복 id가 있을 때다.
- 비로그인은 "로그인" 권한 API에서 401 `UNAUTHORIZED`다.

- 구현 (W3-04, 12/02): 활성 회원만 최근 가입순(id 내림차순)으로 준다. 탈퇴 회원은 목록에서 빠지고 역할 변경도 404다. `keyword`는 앞뒤 공백을 지우고 `loginId`·`nickname` 부분 일치로 찾는다(`%`·`_`는 글자 그대로). 비밀번호 해시·이름·상태는 보내지 않는다. 결정 근거는 [회원 권한 API 결정](inji0212/decisions/2026-12-02-회원-권한-API.md).
- 목록: `page` 0부터, `size` 기본 20·1~50 (확인 필요). `keyword`는 50자 이하.

```json
GET /api/admin/users?keyword=kim&page=0&size=20
200 {"content": [{"id": 12, "loginId": "kim01", "nickname": "김멘토", "role": "USER", "createdAt": "2026-12-02T10:15:30"}], "page": 0, "size": 20, "totalElements": 1}
```

- 역할 변경: `role`은 `USER`·`MENTOR`만 받는다(대소문자 구분). 같은 역할이면 바꾸지 않고 200이다. 대상 행을 `SELECT ... FOR UPDATE`로 잠그고 바꾼다. CSRF 필요.

```json
PATCH /api/admin/users/12/role   {"role": "MENTOR"}
200 {"id": 12, "loginId": "kim01", "nickname": "김멘토", "role": "MENTOR", "createdAt": "2026-12-02T10:15:30"}
```

- 에러: 400 `INVALID_PAGE`(page·size 범위) · 400 `INVALID_KEYWORD`(50자 초과) · 400 `INVALID_ROLE`(`USER`·`MENTOR` 밖, `ADMIN`, 누락) · 404 `USER_NOT_FOUND`(없는 회원·탈퇴 회원) · 409 `ADMIN_ROLE_LOCKED`(대상이 ADMIN). 공통으로 USER·MENTOR 403 `FORBIDDEN`, 비로그인 401 `UNAUTHORIZED`, CSRF 없으면 403이다.
- 역할 전환 규칙 (확인 필요): `USER`↔`MENTOR`만 바꾼다. ADMIN은 이 API로 주지도 거두지도 않는다. 요청자가 ADMIN이므로 자기 자신 변경도 409로 막힌다. ADMIN 지정·해제는 DB에서 직접 한다.
- 세션 반영: 역할이 바뀐 회원의 기존 세션은 끊지 않는다. 세션 필터가 요청마다 `users`의 `role`로 권한을 다시 만들어 다음 요청부터 새 역할이 적용된다. 로그아웃·재로그인은 필요 없다.
- 화면 A-04(`AdminUserView.vue`)는 화면 담당 몫이라 이번에 고치지 않았다. 프론트 함수는 `frontend/src/api/adminUsers.js`.

### 2.2 경험 기록 = F1301~F1304 (이인지)

| 기능 ID | 메서드 | 경로 | 요청 | 응답 |
|---|---|---|---|---|
| F1301 | POST | `/api/experiences` | doneDate(시작일), endDate(선택), ongoing(선택, 기본 false), type, task(5,000자 이하, 12/23), outputLink, title(선택, 100자), competencies[{competencyId, level}] | 201 `{id}` |
| F1302 | GET | `/api/experiences?from=&to=&type=&competencyId=&jobRoleId=&keyword=&page=&size=&sort=` | - | 200 페이지 |
| F1302 | GET | `/api/experiences/{id}` | - | 200 기록 + 태그 + 체크아웃 |
| F1303 | PATCH | `/api/experiences/{id}` | 작성 항목과 같음 | 200 (revision +1, 관련 분석 STALE) |
| F1304 | DELETE | `/api/experiences/{id}` | - | 204 (관련 AI 결과 숨김) |
| WT-07 | GET | `/api/experiences/{id}/deletion-impact` | - | 200 `{challengeCertificationCount, challengeCount}` (이 기록을 지우면 함께 사라질 챌린지 인증 수와, 그 인증이 걸린 챌린지 수). 남의 기록·없는 기록은 404 `EXPERIENCE_NOT_FOUND` |
| B1 (WD-01) | GET | `/api/experiences/{id}/skill-tags` | - | 200 `{experienceRevision, jobId, stale, items[]}` (경험→역량 추천 조회) |
| B1 (WD-01) | PATCH | `/api/experiences/{id}/skill-tags/{suggestionId}` | `{decision: "ACCEPTED"\|"REJECTED", level?: 1\|2}` | 200 추천 한 건 `{id, competencyId, competencyName, suggestedLevel, reason, rank, decision, decidedAt}` |

- 목록 조건 (디자인 v2, 12/23): 조건은 모두 선택이고 함께 주면 모두 만족하는 내 기록만 준다. 조건을 더해도 응답 모양은 같다.
  - `keyword`: 제목·한 일·붙인 역량 이름에 들어 있는 글자. 앞뒤 공백은 버리고 비어 있으면 조건 없음으로 본다. `%`·`_`는 글자 그대로 찾는다. 50자를 넘으면 400 `INVALID_KEYWORD`.
  - `jobRoleId`: 그 직무에 이어진 역량(`role_competency`)이 하나라도 붙은 기록. 여러 직무에 이어진 역량은 각 직무에서 모두 나온다. 0 이하면 400 `VALIDATION_FAILED`, 없는 직무면 빈 목록.
- 태그는 1개 이상 필수. `level`은 1(도움 받아)·2(독립).
- 기간 (QA2, 12/12): `doneDate`는 시작일이고 분석·체크아웃·챌린지·목록 필터·정렬이 이 날짜를 그대로 쓴다. `endDate`(선택)가 없으면 하루짜리이거나 `ongoing=true`인 진행 중이다. `endDate`가 `doneDate`보다 빠르면 400 `INVALID_PERIOD`, `doneDate`·`endDate`가 2000-01-01보다 이르거나 서울 기준 오늘보다 늦어도 400 `INVALID_PERIOD`(12/21), `ongoing=true`인데 `endDate`가 있으면 400 `VALIDATION_FAILED`. 응답(목록·상세·PATCH)에 `endDate`(없으면 null)·`ongoing`이 들어간다. 수정은 전체 교체라 `endDate`를 빼면 지워진다.
- 종류 `type`: `CLASS`·`ASSIGNMENT`·`PROJECT`·`SELF`에 `INTERN`(인턴)·`ACTIVITY`(대외활동)·`CONTEST`(공모전)·`CERT`(자격증·교육)·`PARTTIME`(아르바이트)·`OTHER`(기타)를 더했다. 그 밖은 400. 변경 기록: [경험 기간과 종류 추가](inji0212/changes/2026-12-12-경험-기간과-종류-추가.md)
- 타인 기록은 404.
- `deletion-impact`는 지금 달성도에 실제로 세어지는 인증만 센다: 참여 중(`JOINED`)이고 지워지지 않은 챌린지에서, 챌린지 달성도와 같은 유효 인증 조건(`ChallengeMapper.xml`의 `validCertification`: 체크아웃의 날짜가 챌린지 기간 안이고 오늘(Asia/Seoul) 이후가 아님)을 만족하는 체크아웃 인증. 체크아웃의 날짜 기준이 바뀌면(QA D-6, #585) 이 수도 함께 따라간다. 실험 인증은 기록을 지워도 남아서 세지 않는다.
- 경험→역량 추천 = B1 (WD-01, 12/07). 추천을 만드는 요청은 `POST /api/ai-jobs`(`feature=SKILL_TAG`, `experienceId`, 2.6절)이고, 결과는 `ai_result`에 JSON으로도 남지만 화면은 아래 두 API로 읽고 결정한다. 설계와 판단 이유는 [역량 추천 변경 기록](inji0212/changes/2026-12-07-WD-01-역량-추천.md).
  - `GET /api/experiences/{id}/skill-tags`: 가장 최근 `SKILL_TAG` 작업의 추천만 준다. 추천을 받은 적이 없으면 `jobId=null`, `items=[]`, `stale=false`. `stale`은 추천을 받은 뒤 경험이 고쳐졌다(revision이 달라졌다)는 뜻이다.
    ```json
    GET /api/experiences/5/skill-tags
    200 {"experienceRevision": 1, "jobId": 31, "stale": false,
         "items": [{"id": 90, "competencyId": 1, "competencyName": "REST API 설계", "suggestedLevel": 2,
                    "reason": "직접 API를 만들고 배포했습니다.", "rank": 1, "decision": "PENDING", "decidedAt": null}]}
    ```
  - `PATCH /api/experiences/{id}/skill-tags/{suggestionId}`: `ACCEPTED`면 경험에 역량 태그를 붙인다(`level`을 생략하면 추천 수준, 같은 역량 태그가 이미 있으면 수준만 바꾼다). `REJECTED`는 기록만 남기고 태그는 붙지 않는다. 경험의 `revision`은 올리지 않는다(같은 작업의 남은 추천이 낡은 것이 되지 않게). 사람이 수락하기 전에는 AI 추천이 경험 태그가 되지 않는다.
  - 오류: 400 `INVALID_DECISION`(decision이 ACCEPTED·REJECTED가 아님)·`INVALID_LEVEL`(level이 1·2가 아님), 404 `EXPERIENCE_NOT_FOUND`(남의 경험 포함)·`SKILL_TAG_SUGGESTION_NOT_FOUND`(그 경험의 추천이 아님), 409 `SUGGESTION_ALREADY_DECIDED`(PENDING이 아님)·`SUGGESTION_STALE`(추천을 받은 뒤 경험이 고쳐짐, 추천을 다시 받는다).
  - 경험을 삭제하면 그 경험의 추천과 작업의 결과·호출 기록을 지운다. `SKILL_TAG` 작업 행은 하루 한도에 계속 세도록 남기고 `experience_id`만 비운다. 그 작업을 `GET /api/ai-jobs/{id}`로 조회하면 `FAILED`와 `EXPERIENCE_NOT_FOUND`를 준다. 회원 탈퇴는 작업 행까지 모두 지운다.
- 구현 (W1-07): 페이지 크기는 1~50, 정렬은 `doneDate,desc`(기본) 또는 `doneDate,asc`. 수정은 작성 항목 전체와 태그를 교체한다. 삭제하면 연결된 체크아웃도 삭제된다. 분석 상태는 원본 revision·삭제 여부를 조회할 때 비교하며 관련 브리핑 결과를 숨긴다.
- 체크아웃 날짜 함께 바꿈 (12/22): PATCH로 시작일(`doneDate`)을 바꾸면, 옛 시작일과 `doneDate`가 같던 그 경험의 체크아웃 `doneDate`도 새 시작일이 된다. 날짜가 다른 체크아웃(나중에 추가한 것)은 그대로다.

### 2.3 체크아웃 = JL01 (이인지)

| 메서드 | 경로 | 요청 | 응답 |
|---|---|---|---|
| POST | `/api/checkins` | experienceId, jobRoleId?, reason, retryIntent?, immersion?, difficulty?, doneDate | 201 |
| GET | `/api/checkins?experienceId=&jobRoleId=&sort=` | - | 200 페이지 |
| GET·PATCH·DELETE | `/api/checkins/{id}` | - | 200 / 200 / 204 |
| GET | `/api/checkins/{id}/deletion-impact` | - | 200 `{challengeCertificationCount, challengeCount}` (WT-07, 경험 쪽과 같은 규칙). 남의 체크아웃·없는 체크아웃은 404 `CHECKIN_NOT_FOUND` |

- `retryIntent`, `immersion`은 1~5. 서버는 `jobRoleId`·`retryIntent`·`immersion`을 비워도 받는다(null). 화면(S-07·S-09)은 계기·다시 하고 싶은 정도·몰입도·관련 직무를 필수로 받고, '아직 모르겠어요'면 `jobRoleId` 없이 보낸다.
- 새 기록 화면(S-07)은 `POST /experiences` 다음 `POST /checkins`를 이어서 부른다. 체크아웃만 실패하면 화면에 머물며, 다시 저장해도 경험은 새로 생기지 않는다(내용을 고쳤으면 `PATCH`).
- PATCH는 experienceId, doneDate, reason과 선택 필드의 현재 값을 모두 보낸다. experienceId는 바꿀 수 없다.
- 수정·삭제 시 관련 분석을 STALE로 바꾼다.
- 응답에 `createdDate`(체크아웃을 남긴 한국 날짜, `YYYY-MM-DD`)가 있다. 수정해도 바뀌지 않는다. `doneDate`는 그대로이며, 새 기록 화면에서 남기면 경험 시작일, 기록 상세에서 나중에 추가하면 추가한 날(한국 시간)이 들어간다. 홈 주간 막대와 챌린지 인증은 `createdDate`로 센다. 분석은 `doneDate`를 쓴다.
- `sort`는 `doneDate`(기본, 체크아웃 날짜 최신순) 또는 `createdAt`(남긴 순서 최신순). 그 밖의 값은 400.

### 2.4 직무·역량 사전 = JL02 (임주형)

| 메서드 | 경로 | 응답 |
|---|---|---|
| GET | `/api/job-roles?keyword=` | 200 직무 4종 목록 |
| GET | `/api/job-roles/{id}` | 200 하는 일, 핵심 역량, 예시 작업, 커리어넷 설명, 출처·기준일 |
| GET | `/api/job-roles/{id}/baseline` | 회원. 200 기준선 항목별 `내 기록 있음 / 미확인`, 기준 종류·출처·기준일 |
| GET | `/api/competencies?jobRoleId=&keyword=` | 회원. 200 역량 목록 (경험 태그 선택용) |
| GET | `/api/skills?keyword=` | 200 기술 목록 (별칭 포함 검색). 비회원도 쓴다(공고 검색 필터, 12/03) |

### 2.5 분석 = F1305·JL07·JL10 (임주형)

| 메서드 | 경로 | 요청 | 응답 |
|---|---|---|---|
| POST | `/api/analyses` | periodStart, periodEnd | 201 스냅샷 (`Idempotency-Key`) |
| GET | `/api/analyses` | - | 200 이력 페이지 |
| GET | `/api/analyses/latest` | - | 200 최신 스냅샷 |
| GET | `/api/analyses/{id}` | - | 200 직무별 2축 점수·4분면·근거 수·보류 이유 |
| GET | `/api/analyses/{id}/roles/{jobRoleId}/evidence` | - | 200 근거 목록 (경험·체크아웃·회고 링크) |
| GET | `/api/analyses/{id}/briefing` | - | 200 이 분석에서 가장 최근에 요청한 `BRIEFING` 작업(`GET /api/ai-jobs/{id}`와 같은 모양, 상태는 `PENDING`·`RUNNING`·`SUCCEEDED`·`FAILED` 그대로, 근거 기록이 지워진 분석은 `FAILED`·`ANALYSIS_INVALIDATED`). 요청한 적 없으면 204(본문 없음). 없거나 남의 분석이면 404 `ANALYSIS_NOT_FOUND`. AI를 부르지 않고 하루 한도도 쓰지 않는다. 분석 화면이 받은 브리핑을 다시 보여 줄 때 쓴다 |
| GET | `/api/analyses/compare?before=&after=` | - | 200 `{before, after, roles[{jobRoleId, jobRoleName, experience·preference·quadrant·holdReason: {before, after}}], newEvidence[{sourceType, sourceId, jobRoleId, experienceId, experimentId, title, date}]}` (JL10 축소판). 새 근거는 직무별로 after에만 있는 근거, 최근 것부터. 남의·없는 분석 404 `ANALYSIS_NOT_FOUND`, 값 누락 400 |

`GET /api/analyses/{id}` 응답 예시:

```json
{
  "id": 42,
  "status": "CURRENT",
  "periodStart": "2026-12-01",
  "periodEnd": "2026-12-14",
  "exploreGoal": "COMPARE",
  "formulaVersion": "f1",
  "dictionaryVersion": "v1",
  "scores": [
    {
      "jobRoleId": 1,
      "jobRoleName": "백엔드",
      "experienceScore": 37.5,
      "preferenceScore": null,
      "evidenceCount": 3,
      "preferenceDays": 1,
      "quadrant": null,
      "holdReason": "PREFERENCE_DAYS_LT_2"
    }
  ]
}
```

- `quadrant`: `NEXT_CANDIDATE`(둘 다 50 이상) · `CHECK_PREFERENCE`(경험만 높음) · `EXPAND_EXPERIENCE`(선호만 높음) · `LOW_PRIORITY`(둘 다 낮음) · null(근거 부족)
- `holdReason` (W1-10 구현, 하나만 준다. 우선순위 순): `NO_EVIDENCE`(이 직무 경험·선호 응답 모두 없음) · `DICTIONARY_EMPTY`(역량 사전에 핵심 역량 없음) · `EXPERIENCE_COUNT_LT_2`(역량 태그 경험 2건 미만) · `PREFERENCE_DAYS_LT_2`(선호 응답 날짜 2일 미만). 두 축이 모두 있으면 null.
- `experienceScore`·`preferenceScore`는 소수 첫째 자리까지. 근거 부족한 축은 null(화면 "미확인"). 응답에 `createdAt`도 있다.
- `status`는 조회할 때 근거 원본과 비교해 정한다: 근거 경험의 `revision`이 바뀌면 `STALE`, 근거 경험·체크아웃이 지워졌으면 `INVALIDATED`.
- 오류: 기간 오류(시작 > 종료, 종료가 오늘 이후, 366일 초과) 400 `INVALID_PERIOD` · 기간 누락 400 `VALIDATION_FAILED` · 분석이 없거나 다른 사람 것 404 `ANALYSIS_NOT_FOUND`(`latest` 포함) · 분석에 없는 직무 404 `JOB_ROLE_NOT_FOUND` · 같은 `Idempotency-Key`에 다른 기간 409 `IDEMPOTENCY_KEY_REUSED`.
- 이력 `GET /api/analyses?page=0&size=20` (size 최대 50, 최신순).

`GET /api/analyses/{id}/roles/{jobRoleId}/evidence` 응답 예시 (W1-10 구현):

```json
{
  "analysisId": 42,
  "jobRoleId": 1,
  "jobRoleName": "백엔드",
  "items": [
    { "sourceType": "EXPERIENCE", "sourceId": 7, "experienceId": 7, "doneDate": "2026-12-02", "title": "회원 API 만들기",
      "competencies": [{ "competencyId": 1, "name": "서버 프로그램 구현", "level": 2 }],
      "reason": null, "immersion": null, "retryIntent": null },
    { "sourceType": "CHECKIN", "sourceId": 3, "experienceId": 7, "doneDate": "2026-12-02", "title": "회원 API 만들기",
      "competencies": [], "reason": "DONE", "immersion": 4, "retryIntent": 5 }
  ],
  "nextQuestions": ["백엔드 작업을 한 날 체크아웃에서 다시 하고 싶은지 답하면 선호 점수를 볼 수 있어요. (다른 날 2일 이상)"]
}
```

- `items`는 날짜순. 경험의 `competencies`는 이 직무 핵심 역량 태그만(level 1 도움 · 2 단독). 체크아웃의 `title`은 연결된 경험의 작업 내용.
- 회고(`RETRO`)는 v1 공식(f1)이 체크아웃만 선호 근거로 써서 아직 넣지 않는다.
- `nextQuestions`는 `holdReason`에 맞춘 규칙 문장이다. 두 축이 다 있으면 빈 배열.

### 2.6 AI = F1316·F1317 (임주형)

| 메서드 | 경로 | 요청 | 응답 |
|---|---|---|---|
| POST | `/api/ai-jobs` | feature(`BRIEFING`·`EXPERIMENT`·`RETRO`·`POSTING_HELPER`·`COVER_DRAFT`·`COVER_REVIEW`·`COVER_REWRITE`·`SKILL_TAG`·`JOB_COMPARE`·`ASSISTANT`), snapshotId?, jobRoleId?, experimentId?, postingId?, questions?, experienceId?, jobRoleIds?, question?, contextAfterId? | 202 `{id, feature, status, result, error}` (`Idempotency-Key`) |
| GET | `/api/ai-jobs/quota` | - | 200 `{limit, used, remaining, resetsAt, unlimited}` (회원 전용, QA D-21) |
| GET | `/api/ai-jobs/{id}` | - | 200 `{id, feature, status, result, error, finishedAt}` |
| POST | `/api/ai-jobs/{id}/retry` | - | 202 (조회와 같은 모양) |
| POST | `/api/ai-jobs/{id}/cancel` | - | 200 (조회와 같은 모양). 진행 중이면 `FAILED`·`AI_JOB_CANCELLED`, 이미 끝났으면 그 결과 그대로. 남의 작업은 404 |
| POST | `/api/ai-jobs/{id}/seen` | finishedAt? (받은 결과의 완료 시각) | 204. 남의 작업·없는 작업은 404 `AI_JOB_NOT_FOUND` |
| GET | `/api/assistant/config` | - | 200 `{enabled, maxQuestionLength}` (회원 전용. `enabled`는 운영자 스위치) |
| GET | `/api/assistant/history` | size?(기본 10, 1~20), beforeId?, afterId? | 200 `{items[{jobId, result}], hasMore, latestJobId}` (회원 전용, 12/22) |

- 프론트는 `GET /api/ai-jobs/{id}`를 2초 간격으로 조회한다. 최대 60초까지 기다린다.
- 화면이 `SUCCEEDED`·`FAILED`를 받으면 `POST /api/ai-jobs/{id}/seen`을 보낸다. 서버는 그 작업의 안 읽은 같은 종류(성공/실패) 알림을 읽음으로 하고, 알림이 아직 없으면 이번 시도의 알림을 읽음 상태로 먼저 저장한다(나중에 알림 생성이 같은 키라 건너뛴다). 어느 쪽이 먼저 와도 결과가 같다. 시도는 완료 시각(`finishedAt`, 초 단위)으로 가르고, 본문 `finishedAt`이 지금 작업의 완료 시각과 다르면(그 사이 다시 시도) 무시한다. 진행 중인 작업이면 아무것도 하지 않는다. 화면을 떠난 뒤 끝난 작업은 신호가 없어서 안 읽은 알림으로 남는다.
- 작업을 접수하면 화면은 주소에 `?aiJobId={id}`를 남겨, 기다리는 중 새로고침해도 `GET /api/ai-jobs/{id}`로 같은 작업을 이어서 기다린다(알림 이동이 쓰는 쿼리와 같다).
- `status`: `PENDING`·`RUNNING`·`SUCCEEDED`·`FAILED`. `result`는 `SUCCEEDED`일 때만 있고 기능별 JSON(통합명세서 17.2절 스키마)이다. `error`는 `FAILED`일 때만 있고 `{code, message}`다. `finishedAt`은 작업이 `SUCCEEDED`·`FAILED`가 된 시각(`ai_job.updated_at`, `Asia/Seoul`, ISO-8601 예 `2026-12-08T09:05:07`)이고 `PENDING`·`RUNNING`이면 `null`이다. 요청(202)·재시도 응답도 같은 모양이다. 화면은 이 값으로 "N월 N일 HH:MM 생성"을 보여 준다.
- 서버가 근거 ID를 검증한다. 실패하면 1회 재시도 후 `FAILED`로 바꾼다.
- 구현 (W1-12·W1-13, 12/02): `BRIEFING`(`snapshotId` 필수)과 `EXPERIMENT`(`jobRoleId` 필수, `snapshotId`를 생략하면 최신 분석, 분석이 없으면 404 `ANALYSIS_NOT_FOUND`)를 받는다. `RETRO`(`experimentId` 필수, 회고를 저장해 완료한 내 실험만. 400 `EXPERIMENT_REQUIRED`·404 `EXPERIMENT_NOT_FOUND`·409 `RETROSPECTIVE_REQUIRED`, W2-02 12/02)도 받는다. 결과 모양은 05 문서 3.3.
  - `POSTING_HELPER` (S-20 AI 공고 도우미, 12/04): `postingId` 필수. 공고 하나의 예상 면접 질문(C3)과 한 줄 요약·공백 역량(C4)을 한 번 호출로 받는다. 같은 공고는 고정 `Idempotency-Key`로만 이전 결과를 다시 받고(입력 해시 캐시는 쓰지 않는다), "다시 받기"는 새 키라서 같은 입력이어도 AI를 다시 부르고 한도를 차감한다. `result`: `{postingId, summary, questions[{question, requirements[{id, name}], experiences[{id, name}], answerHint}], gaps[{competencyId, competencyName, requirementType, sentence}], hasExperience, promptVersion}` (모양과 프롬프트는 05 문서 3.5). 요청 오류: 400 `POSTING_REQUIRED`, 404 `POSTING_NOT_FOUND`, 409 `POSTING_REQUIREMENTS_EMPTY`(승인된 요구 없음)·`EVAL_POSTING_LOCKED`(평가용 공고, 평가가 끝날 때까지). 작업 실패 `error.code`: `AI_INVALID_OUTPUT` 등 (검증 실패 사유는 3.5).
  - `SKILL_TAG` (B1 경험→역량 추천, WD-01 12/07): `experienceId` 필수. 내 경험 한 건의 종류(`type`)와 내용(`task`)만 AI에 보내고(산출물 링크·날짜·이름·아이디·닉네임은 보내지 않는다) 역량 사전 전체를 후보로 줘서 최대 3개를 고르게 한다. 서버는 후보에 없는 역량 id·중복·1과 2가 아닌 level을 버리고, 하나도 남지 않으면 한 번 다시 부른 뒤 `FAILED`(`AI_INVALID_OUTPUT`)로 바꾼다. 성공하면 `result`와 함께 `skill_tag_suggestion`에 PENDING으로 저장한다(조회·수락·거절은 2.2절). `result`: `{suggestions[{competencyId, competencyName, level, reason}], promptVersion: "skill-tag-v1"}`. 같은 경험 내용이면 입력 해시 캐시로 모델을 부르지 않고 이전 결과를 쓰며 새 작업에도 추천을 저장한다. 같은 `Idempotency-Key`를 같은 경험에 다시 쓰면 처음 작업을, 다른 경험에 쓰면 409 `IDEMPOTENCY_KEY_REUSED`다. 하루 한도 20회에 센다. 요청 오류: 400 `EXPERIENCE_REQUIRED`, 404 `EXPERIENCE_NOT_FOUND`(남의 경험 포함). 작업 실패 `error.code`: `AI_INVALID_OUTPUT`, 요청 뒤 경험이 지워졌으면 `EXPERIENCE_NOT_FOUND`(보통은 작업 행도 같이 지워져 `AI_JOB_NOT_FOUND`).
  - `JOB_COMPARE` (D4 직무 비교, 12/09): `jobRoleIds` 필수(서로 다른 직무 id 두 개, 서버가 작은 id를 a로 정렬). 두 직무의 NCS 능력단위·기준선·승인된 공고 요구 문장(평가용 제외)을 근거로 항목 3개를 비교한다. `result`: `{jobRoles[{key, id, name}], summary?, items[{aspect, label, a{text, evidenceIds}, b{text, evidenceIds}}], uncertainties[], baseline{label, a[], b[]}, evidence{id: {type, title, text}}}`. 요청 오류: 400 `JOB_COMPARE_INVALID`, 404 `JOB_ROLE_NOT_FOUND`, 409 `JOB_COMPARE_EVIDENCE_EMPTY`(한쪽 직무의 근거나 공고 요구 근거가 없음). 같은 키로 다른 쌍을 보내면 409 `IDEMPOTENCY_KEY_REUSED`. 같은 입력 캐시를 쓰지 않는다. 프롬프트와 검사는 05 문서 3.9.
  - `COVER_DRAFT`·`COVER_REVIEW` (S-35 자소서 초안·첨삭, 12/04): `postingId`와 `questions[{question, limit, text?}]` 필수. 문항은 1~3개, `question` 1~200자, `limit`(글자 수 제한) 100~2000, 첨삭(`COVER_REVIEW`)은 문항마다 `text`(사용자가 쓴 글) 1~3000자도 필수다(초안은 `text`를 무시한다). 공고 도우미와 같은 범위의 승인된 요구 역량·내 경험 15건만 AI에 보내고 공고 본문은 보내지 않는다. 같은 공고·같은 문항 입력은 입력 해시로 만든 `Idempotency-Key`로만 이전 결과를 다시 받고(입력 해시 캐시는 쓰지 않는다. 새 키의 "다시 만들기"는 같은 입력이어도 AI를 다시 부르고 한도에 센다), 같은 키로 다른 입력을 보내면 409 `IDEMPOTENCY_KEY_REUSED`다. 새 테이블 없이 입력은 실행 전까지 `ai_result`에 임시로 두고 성공하면 결과로 덮는다. 사용자가 고친 글은 저장하지 않는다.
    - 첨삭 결과의 구조 진단(12/23, `cover-review-v4`): `answers[]`에 `questionType`(`JOB_SKILL`·`MOTIVATION`·`COLLABORATION`·`PROBLEM_SOLVING`·`OTHER`), `questionTypeLabel`, `checks[{key, label, status, quote, comment, question, hint}]`, `material{experience{id, name}, reason}|null`이 더해졌다. `status`는 `GOOD`·`WEAK`·`MISSING`이고 `question`은 `GOOD`이면 `null`이다. `quote`·`comment`도 `null`일 수 있다. 예전 결과에는 이 필드가 없다. `suggestions`는 빈 배열일 수 있다.
  - `COVER_REWRITE` (S-35 자소서 다시 쓰기, 12/23): 첨삭과 같은 입력에 문항마다 `answers[{key, question, answer}]`(보완 질문의 답, 답 하나는 500자까지)가 1개 이상 필수다. 잘못되면 400 `COVER_ANSWERS_INVALID`. 결과는 `{kind: "REWRITE", postingId, answers[{no, question, limit, text, charCount, overBy, unsupportedSkills, isTrimmed}]}`. `isTrimmed`는 입력에 없는 숫자가 든 문장을 서버가 뺐다는 뜻이다. 사용자의 글을 서버가 바꾸지는 않는다.
  - 자소서 요청의 `experienceIds`(선택, 경험 id 배열): 주면 내 경험 중 그 id만 최근 순 최대 15건을 쓰고(남의 경험·지운 경험 id는 조용히 빠진다), 안 주면 최근 15건을 쓴다. null 원소·0 이하 id·51개 이상이면 400 `COVER_EXPERIENCES_INVALID`, 걸러서 0건이면 초안은 409 `COVER_EXPERIENCE_EMPTY`(첨삭은 진행). 같은 키로 다른 경험 선택을 보내면 409 `IDEMPOTENCY_KEY_REUSED`다.
    - 초안 `result`: `{kind: "DRAFT", postingId, requestHash, answers[{no, question, limit, charCount, overBy, paragraphs[{text, grounded, unsupportedSkills?, experiences[{id, name}], requirements[{id, name}]}]}], experienceIds, promptVersion: "cover-draft-v3"}`. `experienceIds`는 이 요청의 "사용할 경험" 선택(안 보냈으면 `null`)으로, 알림으로 결과를 다시 열 때 뺀 경험을 복원하는 데 쓴다. `grounded=false`는 경험 근거가 없는 문단이다. 경험을 인용했어도 문단이 공고 요구 기술(이름·별칭)을 쓰는데 인용한 경험의 제목·역량 이름에 그 기술이 없으면 `grounded=false`와 `unsupportedSkills`(기술 이름 배열, 이 경우에만 있음)를 붙인다. 표시만 바꾸고 작업 실패·재시도는 아니다. `overBy`는 한도를 넘은 글자 수(서버는 한도의 105%까지 통과시킨다).
    - 첨삭 `result`: `{kind: "REVIEW", postingId, requestHash, missing[{requirementId, name, competencyName, requirementType, hasExperience, sentence}], answers[{no, question, limit, text, charCount, overBy, claims[{quote, reason, experiences[{id, name}]}], suggestions[string]}], experienceIds, promptVersion: "cover-review-v2"}`. `text`는 첨삭한 글이고 `experienceIds`는 초안과 같다(둘 다 알림으로 다시 열 때 복원용). `missing`은 서버가 정한 "글에 나오지 않는 공고 요구"(최대 5개)이고 `sentence`만 AI 문장이다. `quote`는 사용자 글에 있는 문장이다.
    - 모양과 프롬프트는 05 문서 3.6·3.7. 요청 오류: 400 `POSTING_REQUIRED`·`COVER_QUESTIONS_INVALID`·`COVER_LIMIT_INVALID`·`COVER_TEXT_INVALID`, 404 `POSTING_NOT_FOUND`, 409 `POSTING_REQUIREMENTS_EMPTY`·`EVAL_POSTING_LOCKED`(평가용 공고, 평가가 끝날 때까지)·`COVER_EXPERIENCE_EMPTY`(초안만, 경험 기록이 하나도 없음). 작업 실패 `error.code`: `AI_INVALID_OUTPUT` 등 (검증 실패 사유는 3.6·3.7). 하루 한도 20회에 센다.
  - `ASSISTANT` (챗봇, 12/21): `question` 필수. `contextAfterId`(선택, 0 이상, 12/22)는 지금 대화의 시작점이다. 이 번호보다 뒤에 본인이 물어 답을 받은 챗봇 질문을 최근 3개까지 보고, 이어 묻는 질문이면 기술·회사·직무·경력 조건만 이어받는다. 없으면 이어받지 않고, 음수면 400이다. `result`: `{status, question, promptVersion, text, claims?, sources[{id, label, text, to}]}`. `status`는 `ANSWERED`·`OUT_OF_SCOPE`·`INSUFFICIENT_EVIDENCE`다. 답하지 못한 두 상태에도 `sources`에 화면 안내가 1~2개 온다(12/22, 질문에 든 말로 서버가 고른다. 근거가 아니라 바로가기다).
  - 챗봇 최근 대화 `GET /api/assistant/history` (12/22): 로그인한 본인의 완료된(`SUCCEEDED`, 검증 통과) `ASSISTANT` 작업만 최신순(id 내림차순)으로 준다. `result`는 `GET /api/ai-jobs/{id}`와 같은 모양이다. `beforeId`는 그 id보다 오래된 것, `afterId`는 그 id보다 새것만 준다. `hasMore`는 `afterId`와 상관없이 준 항목보다 오래된 대화가 있는지, `latestJobId`는 상태와 상관없이 내 마지막 챗봇 작업 id(없으면 `null`)다. `size`가 1~20 밖이면 400 `INVALID_PAGE`, 비로그인은 401. AI를 부르지 않고 하루 한도에 세지 않으며 운영자 스위치가 꺼져 있어도 읽을 수 있다.
  - 같은 사용자·같은 `Idempotency-Key`면 처음 만든 작업을 준다. 같은 키로 다른 분석을 요청하면 409 `IDEMPOTENCY_KEY_REUSED`. 키가 없으면 서버가 만든다.
  - 요청·재시도 응답은 조회와 같은 모양이다. 입력 캐시나 같은 키 재요청으로 이미 끝난 작업이면 `result`가 바로 온다.
  - 근거 기록이 지워진 분석의 브리핑·실험 제안은 조회 때 `status=FAILED`, `error.code=ANALYSIS_INVALIDATED`로 보이고 `result`는 숨긴다 (DB는 그대로, F1304).
  - 사용자별 하루(Asia/Seoul) 20회. 넘으면 429 `AI_RATE_LIMITED`. 운영자(`ADMIN`)와 서버 설정 `AI_UNLIMITED_ACCOUNTS` 에 아이디·이메일이 적힌 회원(12/23, 확인되지 않은 이메일은 제외)은 한도가 없다(작업 기록은 그대로 남는다). 동시 요청도 한도를 넘지 않게 사용자 행을 잠그고 센다. 서버·AI 연결 오류로 실패한 작업(`AI_UNAVAILABLE`·`AI_NOT_CONFIGURED`·`AI_BUSY`·`AI_JOB_INTERRUPTED`·`AI_JOB_FAILED`)은 세지 않고, 성공·진행 중·`AI_INVALID_OUTPUT`(토큰을 씀)·분석이나 공고가 지워져 생긴 실패는 센다. 재시도(`retry`)는 같은 작업 행을 다시 돌리므로 성공하면 그 작업을 다시 센다. 오늘 남은 횟수는 `GET /api/ai-jobs/quota`로 읽는다: `limit`(하루 한도), `used`(오늘 센 작업 수, 한도 검사와 같은 규칙), `remaining`(`limit - used`, 0 아래로 내려가지 않음), `resetsAt`(다음 한국 시간 자정, ISO-8601 `+09:00`). `unlimited`(운영자나 `AI_UNLIMITED_ACCOUNTS` 회원이면 `true`, 한도를 받지 않음). `unlimited`가 `false`이고 `remaining`이 0이면 다음 `POST /api/ai-jobs`가 429다. AI를 부르지 않는다. 같은 입력으로 이미 성공한 결과가 있으면 모델을 부르지 않고 그 결과를 쓴다(`POSTING_HELPER`·`COVER_DRAFT`·`COVER_REVIEW`는 제외, 새 키면 항상 AI를 다시 부른다).
  - 브리핑 `result`: `{analysisId, status(COMPLETE·PARTIAL), summary, claims[{text, evidenceIds, evidenceType}], uncertainties, nextQuestions, promptVersion}`. 근거 ID는 `EXP-경험id`·`CHK-체크아웃id`·`REQ-공고요구id`, `evidenceType`은 `EXPERIENCE`·`CHECKIN`·`POSTING`·`MIXED`.
  - 실험 제안 `result`: `{analysisId, jobRoleId, jobRoleName, availableMinutes, proposals[{task, reason, budgetMinutes, expectedOutput, criterion, retroQuestion, evidence[{id, sourceType, sourceId, title, experienceId|postingId}]}], promptVersion}`. 근거의 `sourceId`는 경험·체크아웃·요구 문장 id이고, 링크 대상은 따로 준다: 경험·체크아웃은 `experienceId`, 공고 문장(`POSTING`)은 `postingId` (12/03, 그 전에 받은 제안에는 없다). 제안은 1~2개이고 시간 합은 `availableMinutes`(프로필 주간 가용 시간, 없으면 120분) 이하다. 성공하면 제안 행도 저장돼 `GET /api/experiment-proposals?aiJobId=`로 읽는다.
  - `error.code`: `AI_INVALID_OUTPUT`(근거·형식 검증 2회 실패) · `AI_UNAVAILABLE`(호출 실패) · `AI_NOT_CONFIGURED`(키 없음) · `AI_BUSY`(대기열 가득) · `AI_JOB_INTERRUPTED`(서버가 다시 시작되어 멈춘 작업. 서버가 뜰 때 남은 `PENDING`·`RUNNING`을 `FAILED`로 바꾸고, `retry`로 다시 시도) · `ANALYSIS_NOT_FOUND`.
  - 요청 오류: 400 `UNSUPPORTED_FEATURE`·`SNAPSHOT_REQUIRED`(브리핑)·`JOB_ROLE_REQUIRED`·`INVALID_IDEMPOTENCY_KEY`, 404 `ANALYSIS_NOT_FOUND`·`AI_JOB_NOT_FOUND`·`JOB_ROLE_NOT_FOUND`(분석에 없는 직무), 409 `ANALYSIS_INVALIDATED`(근거가 지워진 분석)·`AI_JOB_NOT_RETRYABLE`(실패가 아닌 작업 재시도). 공고 추출(`EXTRACT`) 재시도는 409 `EXTRACT_SUPERSEDED`(그 공고에 더 최근 추출이 있음)·`EXTRACT_IN_PROGRESS`·`EVAL_POSTING_LOCKED`도 줄 수 있다 (12/03 W0-08b 대조).

### 2.7 실험·회고 = JL08·JL09 (임주형)

| 메서드 | 경로 | 요청 | 응답 |
|---|---|---|---|
| GET | `/api/experiment-proposals?aiJobId=` | - | 200 AI 제안 목록 |
| POST | `/api/experiment-proposals/{id}/accept` | 수정한 task·budgetMinutes 등(선택) | 201 실험 (`Idempotency-Key`, 중복 수락은 기존 실험 반환) |
| POST | `/api/experiments` | jobRoleId, task, budgetMinutes, expectedOutput, criterion | 201 (직접 작성) |
| GET | `/api/experiments?status=` | - | 200 페이지 |
| GET·PATCH·DELETE | `/api/experiments/{id}` | - | 200 / 200 / 204 |
| PATCH | `/api/experiments/{id}/status` | status, stopReason? | 200 / 409 잘못된 전이 |
| PUT | `/api/experiments/{id}/retrospective` | actual, outputLinks(최대 5개, 선택), outputLink(예전 한 개, 선택), difficulty, retryIntent | 200 (자동 재분석 요청) |
| POST | `/api/experiments/{id}/after-snapshot` | - | 200 (완료한 실험의 `afterSnapshotId`를 지금 기준 분석으로 다시 만듦, 이미 오늘 기준 CURRENT면 그대로) / 409 `EXPERIMENT_NOT_COMPLETED` |

- 상태 전이: `PLANNED → IN_PROGRESS → COMPLETED / STOPPED`
- `COMPLETED`는 회고가 있어야 한다. 없으면 409.
- 시작할 때 `beforeSnapshotId`, 회고 후 `afterSnapshotId`를 서버가 채운다.
- 구현 (W1-13, 12/02): 제안 조회·수락, 직접 작성, 목록·상세·수정·삭제. 본인 것만 보이고 남의 것은 404다.
  - 제안 목록: `{content[{id, aiJobId, jobRoleId, jobRoleName, task, reason, budgetMinutes, expectedOutput, criterion, retroQuestion, evidence, experimentId}], availableMinutes}`. `experimentId`는 이미 수락한 실험이다. 400 `NOT_EXPERIMENT_JOB`, 404 `AI_JOB_NOT_FOUND`, 409 `AI_JOB_NOT_SUCCEEDED`·`ANALYSIS_INVALIDATED`.
  - 수락: 보낸 칸만 바꾸고 나머지는 제안 값. 한 제안에서 실험은 하나(`proposal_id` UNIQUE)라 다시 수락하면 처음 만든 실험을 201로 준다. 404 `PROPOSAL_NOT_FOUND`.
  - 실험 응답: `{id, jobRoleId, jobRoleName, proposalId, task, budgetMinutes, expectedOutput, criterion, status, stopReason, beforeSnapshotId, afterSnapshotId, retrospective{actual, outputLink, outputLinks, difficulty, retryIntent, createdAt}|null, createdAt, updatedAt}`.
  - 입력 범위: task 1~500자, budgetMinutes 5~600, expectedOutput·criterion 200자. 어기면 400 `VALIDATION_FAILED`. 직접 작성의 없는 직무는 404 `JOB_ROLE_NOT_FOUND`.
  - 목록: 최신순 페이지(`page`·`size` 최대 50). 400 `INVALID_STATUS`·`INVALID_PAGE`.
  - 수정(PATCH): `PLANNED`일 때만, 보낸 칸만 바꾼다. 결과물·완료 조건을 빈 문자열로 보내면 지운다. 아니면 409 `EXPERIMENT_NOT_EDITABLE`. 404 `EXPERIMENT_NOT_FOUND`.
  - 삭제: 회고도 함께 지운다. 게시글에 연결된 실험은 409 `EXPERIMENT_REFERENCED`.
- 구현 (W2-02, 12/02): 상태 전이와 회고 저장. 응답은 둘 다 위 실험 응답이다.
  - 상태(PATCH `/status`): `IN_PROGRESS`(시작)는 `PLANNED`에서만, `STOPPED`(중단)는 `IN_PROGRESS`에서만. 그 밖은 409 `INVALID_STATUS_TRANSITION`, `COMPLETED`는 409 `RETROSPECTIVE_REQUIRED`(회고 저장으로만 완료), 모르는 값은 400 `INVALID_STATUS`. 이미 그 상태면 그대로 200. `stopReason`은 255자, 앞뒤 공백 제거.
  - 시작 때 서버가 분석을 새로 만들어 `beforeSnapshotId`로 둔다. 기간은 최신 분석의 시작일 ~ 오늘(분석이 없으면 최근 14일, 최대 366일).
  - 회고(PUT `/retrospective`): `IN_PROGRESS`에서만. 저장과 함께 `COMPLETED`가 되고, 같은 요청 안에서 재분석(시작 분석의 시작일 ~ 오늘)을 만들어 `afterSnapshotId`로 둔다. 응답을 받으면 두 id가 모두 있다. 이미 완료됐고 같은 내용이면 200(재시도), 다르면 409 `EXPERIMENT_NOT_IN_PROGRESS`.
  - 회고 입력: actual 필수 2000자, outputLink http(s) 500자, difficulty 200자, retryIntent 1~5. 빈 문자열은 없음(null). 어기면 400 `VALIDATION_FAILED`.
- 구현 (12/10): 회고 결과물 링크를 최대 5개까지 저장한다.
  - 요청: `outputLinks`(문자열 배열, 선택)와 예전 `outputLink`(문자열, 선택, 계속 받는다). `outputLinks`가 있으면(null이 아니면, 빈 배열 포함) 그것이 이기고, 없으면 `outputLink`가 비어 있지 않을 때 한 개짜리 목록으로 본다. 그래서 지금 화면이 보내는 값(`outputLink`는 항상 첫 링크, `outputLinks`는 링크가 2개 이상일 때만)이 그대로 맞다.
  - 항목 처리: 각 항목의 앞뒤 공백을 지우고 빈 항목(공백만 있는 것 포함)은 버린다. 순서는 그대로다. 버린 뒤 5개를 넘으면 400. 각 항목은 `http(s)://`로 시작하는 주소 500자 이하(`outputLink`와 같은 규칙).
  - 400 `VALIDATION_FAILED`의 `fieldErrors[].field`와 `reason`: 6개 이상은 `outputLinks` / `결과물 링크는 최대 5개까지 적을 수 있어요.`, 형식 오류는 항목 위치를 붙여 `outputLinks[1]`(0부터) / `http:// 또는 https:// 로 시작하는 주소를 적어 주세요.`, 500자 초과는 같은 이름에 길이 오류. `outputLink`(예전)의 오류는 그대로 `outputLink`다.
  - 응답 `retrospective`: `outputLinks`(문자열 배열, 항상 있고 링크가 없으면 `[]`)와 `outputLink`(첫 링크, 없으면 `null`, 호환용). 나머지 칸은 그대로다.
  - 저장: `retrospective.output_links`(TEXT, JSON 배열 글자)에 목록을, `output_link`에 첫 링크를 적는다(AI 회고 코칭이 `output_link`를 읽는다). `output_links`가 NULL인 옛 행은 읽을 때 `output_link` 한 개짜리 목록으로 돌려준다(이전 실행 여부와 상관없이 같은 응답). 공유·팀 응답은 링크를 읽지 않는 것을 그대로 지킨다.
  - 재시도: 이미 완료된 실험에 같은 내용(링크 목록 전체와 순서 포함)을 다시 보내면 200, 다르면 409 `EXPERIMENT_NOT_IN_PROGRESS`.

### 2.8 공고 = JL03~JL06·JL18

| 기능 ID | 메서드 | 경로 | 요청 | 응답 | 담당 |
|---|---|---|---|---|---|
| JL03 | GET | `/api/postings?jobRoleId=&keyword=&skillId=&competencyId=&requirementType=&career=&gapOnly=&includeExpired=&alwaysOpen=&sort=&page=&size=` | - | 200 페이지 | 임주형 |
| JL03 | GET | `/api/postings/live?keyword=` | - | 200 공공기관 채용정보 실시간 목록 (NCS `R600020`, 10분 캐시). 항목에 `scrapped`(로그인한 회원이 저장했으면 `true`, 12/22)가 있고 긴 본문은 없다. 성공한 적이 한 번도 없는데 호출이 실패하면 503 `LIVE_POSTINGS_UNAVAILABLE` | 임주형 |
| JL03 | GET | `/api/postings/live/{id}` | - | 200 실시간 공고 상세(공개, 아래 설명) / 404 `LIVE_POSTING_NOT_FOUND` / 503 `LIVE_POSTINGS_UNAVAILABLE` (12/22 WT-07) | 임주형 |
| JL04 | GET | `/api/saved-postings?page=&size=` | - | 200 페이지. 등록 공고와 실시간 공고를 합친 관심 목록. 항목: `/api/scraps` 항목 + `livePostingId`(등록 공고면 null, 실시간 공고면 `postingId`가 null). 저장한 때 최신순, `page`·`size` 규칙은 `/api/scraps`와 같다. 회원 전용 (12/22 WT-07) | 임주형 |
| JL04 | POST | `/api/live-scraps` | livePostingId, reason?, note? | 201 (항목 + `scheduleAdded`) / 400 `VALIDATION_FAILED` / 404 `LIVE_POSTING_NOT_FOUND`(지금 목록에 없음) / 409 `SCRAP_ALREADY_EXISTS` / 503. 저장할 내용은 서버가 받아 둔 목록에서 복사한다 (12/22 WT-07) | 임주형 |
| JL04 | PATCH·DELETE | `/api/live-scraps/{id}` | reason, note? | 200 / 204. DELETE 는 저장할 때 자동으로 넣은 마감 일정만 같이 지운다. 400 `VALIDATION_FAILED`(PATCH), 404 `SCRAP_NOT_FOUND`(없거나 남의 것) (12/22 WT-07) | 임주형 |
| JL03 | GET | `/api/postings/{id}` | - | 200 상세 + 승인된 요구 역량·인용 문장 / 404 `POSTING_NOT_FOUND` | 임주형 |
| JL06 | GET | `/api/postings/gap?jobRoleId=` | - | 200 근거 있는 역량 / 기록 없는 요구 역량, 공고 수·비율. 회원 전용(비회원 401 `UNAUTHORIZED`, `SecurityConfig`가 `authenticated`로 막는다), 없는 직무 404 `JOB_ROLE_NOT_FOUND` | 임주형 |
| JL06 | GET | `/api/postings/requirement-stats?jobRoleId=` | - | 200 `{jobRoleId, jobRoleName, postingCount, items:[{competencyId, competencyName, postingCount, ratio}]}` 직무별 요구 역량 비율(%), 공개. 없는 직무 404 `JOB_ROLE_NOT_FOUND` | 임주형 |
| JL04 | GET | `/api/scraps?page=&size=` | - | 200 페이지. 항목: id, postingId, title, company, expiresAt, expired, reason, note, savedAt. 제목·회사는 저장할 때의 스냅샷이고 마감일은 공고의 지금 값이다(12/23 WT-07). `expired`는 `expiresAt`이 서울 기준 오늘보다 이전이면 `true`(마감일 없으면 `false`, 홈 `savedPostings`와 같은 규칙). POST·PATCH 응답도 같은 항목 모양. `page` 기본 0, `size` 기본 20(1~50), 범위 밖 400 `INVALID_PAGE`. 저장한 순서 최신순(`savedAt` 내림차순, 같으면 id 내림차순) | 이인지 |
| JL04 | POST | `/api/scraps` | postingId, reason?, note? | 201 (`Location`, 응답에 `scheduleAdded`: 저장하면서 공고 마감일을 내 일정(`DEADLINE`, `source=SCRAP`)에 새로 넣었으면 `true`. 마감일 없음·이미 지남·같은 공고 마감 일정이 이미 있음·일정 한도(500)면 `false`, 12/21 WT-07) / 400 `VALIDATION_FAILED` / 404 `POSTING_NOT_FOUND` / 409 `SCRAP_ALREADY_EXISTS`(같은 공고를 이미 저장) | 이인지 |
| JL04 | PATCH·DELETE | `/api/scraps/{id}` | reason, note? | 200 / 204. DELETE 는 이 공고의 자동 등록 마감 일정(`source=SCRAP`)만 같이 지운다(직접 만든 일정은 남음). 400 `VALIDATION_FAILED`(PATCH), 404 `SCRAP_NOT_FOUND`(없거나 남의 스크랩) | 이인지 |
| JL18 | GET | `/api/admin/postings?page=&size=&keyword=&jobRoleId=&deadlineStatus=&extractStatus=` | - | 200 페이지. 항목: id, title, company, jobRoleId, jobRoleName, expiresAt, evalSplit, extractStatus(가장 최근 추출 작업의 `status`, 없으면 null). 마감·평가용 공고도 모두 보이고 id 내림차순(최근 등록순). `page` 기본 0, `size` 기본 20(1~100), 범위 밖 400 `INVALID_PAGE`. 선택 조건(모두 AND, 없으면 전체): `keyword`(제목·회사 부분 일치, `%`·`_`는 글자 그대로), `jobRoleId`(직무), `deadlineStatus`(`OPEN` 마감일이 오늘 이후, `CLOSED` 마감일이 지남, `ALWAYS` 마감일 없는 상시 채용, 서울 날짜 기준), `extractStatus`(가장 최근 추출이 `FAILED`·`SUCCEEDED`·`RUNNING`(대기 포함), `NONE` 아직 추출하지 않음(평가용 제외), 12/23 WT-07). 그 밖의 값은 400 `INVALID_FILTER`. `totalElements`는 조건에 맞는 건수 | 이인지 |
| JL18 | GET | `/api/admin/postings/{id}` | - | 200 `{id, title, company, jobRoleId, jobRoleName, careerCondition, sourceUrl, body, publishedAt, expiresAt, evalSplit}` / 404 `POSTING_NOT_FOUND` | 이인지 |
| JL18 | POST | `/api/admin/postings` | title, company, jobRoleId, body, sourceUrl, expiresAt 또는 alwaysOpen=true, careerCondition?, publishedAt?, evalSplit? | 201 상세와 같은 모양 (`Location`) / 400 `INVALID_POSTING`(필수 칸 규칙은 표 아래 설명, 칸별 `fieldErrors`) | 이인지 |
| JL18 | PATCH | `/api/admin/postings/{id}` | POST와 같은 10개 중 바꿀 필드만 (부분 수정, 보내지 않은 칸은 기존 값으로 채운 결과 전체를 POST와 같은 규칙으로 검사) | 200 상세와 같은 모양 / 400 `INVALID_POSTING` / 404 `POSTING_NOT_FOUND` / 409 `POSTING_EXTRACT_RUNNING`·`POSTING_HAS_REQUIREMENTS`. 마감일·제목·회사가 바뀌면 관심 공고가 만든 일정(`source=SCRAP`)도 수정이 커밋된 뒤 따로 맞춘다(실패해도 수정 응답은 200이고 서버 로그에 남는다)([규칙](juhyung1/changes/2026-12-22-관심-공고-마감일-일정-반영.md), 12/22 WT-07) | 이인지 |
| JL18 | DELETE | `/api/admin/postings/{id}` | - | 204 / 404 `POSTING_NOT_FOUND` / 409 `POSTING_IN_USE` | 이인지 |
| JL18 | POST | `/api/admin/postings/summaries/generate?limit=` | - | 200 `{requested, generated, failed}`. 본문이 있고 `ai_summary`가 없는 공고를 id 큰 순서로 `limit`(기본 20, 1~50, 밖이면 400 `INVALID_LIMIT`)개 AI 3줄 요약(`posting-summary-v1`). 회원 AI 한도·`ai_job` 을 쓰지 않는다. 건별 실패(모델 오류·형식·숫자 검사)는 건너뛰고 `failed` 로 센다. 운영자 전용·CSRF (12/21 WT-07) | 이인지 |
| JL05 | POST | `/api/admin/postings/{id}/extract` | - | 202 AI 작업 (`feature=EXTRACT`). 평가용(`EVAL`) 공고는 409 `EVAL_POSTING_LOCKED` (`app.ai.allow-eval-extract=true`일 때만 허용, 기본 false, 12/03). 404 `POSTING_NOT_FOUND`, 409 `POSTING_BODY_EMPTY`(본문 없음)·`EXTRACT_IN_PROGRESS`(같은 공고 추출이 진행 중) | 임주형 |
| JL05 | GET | `/api/admin/requirements?reviewStatus=&postingId=&page=&size=` | - | 200 페이지. `reviewStatus` 기본 `PENDING`(`PENDING`·`APPROVED`·`EDITED`·`EXCLUDED`), `postingId` 선택. 공고 id, 요구 id 순 | 임주형 |
| JL05 | PATCH | `/api/admin/requirements/{id}` | reviewStatus(`APPROVED`·`EDITED`·`EXCLUDED`), competencyId?, skillId?, requirementType?(`REQUIRED`·`PREFERRED`·`UNSPECIFIED`) | 200 / 404 `REQUIREMENT_NOT_FOUND` | 임주형 |

- 관리자 공고 등록·수정(JL18) 필수 칸: `title`·`company`(1~255자), `jobRoleId`, `body`(공백만 있으면 비어 있는 것), `sourceUrl`(http(s) 주소), `expiresAt`. 게시일(`publishedAt`)은 선택이다. 상시 채용은 `alwaysOpen: true`로 보내고 이때 `expiresAt`은 비워야 하며(`expiresAt`을 함께 보내면 400), DB에는 `expires_at = NULL`로 저장한다. `alwaysOpen`은 응답에 없고 `expiresAt: null`이 상시 채용이다. 마감일이 게시일보다 빠르면(둘 다 있을 때) 400. 오류는 400 `INVALID_POSTING`에 칸별 `fieldErrors: [{field, reason}]`(field는 요청 필드 이름)를 담는다. 부분 수정은 보내지 않은 칸을 기존 값으로 채워 전체를 검사하므로, 본문·원문 링크가 비어 있는 옛 공고는 수정할 때 채워야 한다. 마감일이 없는 옛 공고는 `alwaysOpen`·`expiresAt`을 모두 보내지 않는 수정에서 상시 채용으로 이어진다.
- `skillId`: 반복해서 여러 개를 보낼 수 있다(`skillId=1&skillId=2`, 쉼표 `1,2`도 받는다). 고른 기술을 **모두** 확정된 요구로 가진 공고만 나온다(AND). 같은 id를 반복하면 하나로 센다. 최대 10개이고 넘으면 400 `TOO_MANY_SKILLS`. 하나만 보내는 기존 요청은 그대로 된다 (12/06).
- `requirementType`: `REQUIRED`(DB `REQUIRED`만) · `PREFERRED`(DB `PREFERRED`만, "우대만") · `ANY`(DB `REQUIRED`·`PREFERRED`·`UNSPECIFIED` 전부, 기본). `skillId`를 함께 보낼 때만 적용하고, 기술이 여러 개면 기술마다 그 기술의 요구 종류에 적용한다(Java 필수 + SQL 필수). 그 밖의 값은 400 `INVALID_REQUIREMENT_TYPE`.
- `career`: `NEWCOMER` · `EXPERIENCED` · `ANY`. `job_posting.career_condition`도 이 세 값으로 고정한다. `NEWCOMER`·`EXPERIENCED`를 고르면 경력 무관(`ANY`) 공고도 함께 나온다. `career=ANY`나 생략은 거르지 않는다 (12/02 유예린 요청).
- `competencyId`: 확정된 요구 중 그 역량이 직접 걸렸거나 그 역량에 속한 기술이 걸린 공고만. 공백 분석(JL06)과 같은 역량 판단이라 S-22 "이 역량이 필요한 공고"에 쓴다. `requirementType`은 적용하지 않는다 (12/03).
- `gapOnly=true`: 내 공백 역량(JL06 공백 분석 결과)이 요구되는 공고만. 로그인 필요, 비회원은 401.
- `sort`: `deadline`(마감 임박순, 기본) · `latest`(최신 등록순) · `recommended`(추천순). `recommended`는 로그인 필요, 비회원은 401.
- `recommended` 규칙: 4분면 점수가 높은 관심 직무의 공고를 먼저 고르고, 그 안에서 근거 일치율 내림차순으로 정렬한다. 근거 일치율 = 공고 요구 역량 중 내 경험 기록에 근거가 있는 비율이고, 필수 역량에 가중치를 둔다. JL06 공백 분석 데이터를 재사용한다.
- `includeExpired`: 기본 `false`(마감 공고 숨김). `true`면 마감 공고도 보인다. 통계(JL06·공고 비교)에는 마감 공고도 포함한다.
- `alwaysOpen`: 기본 `false`(거르지 않음). `true`면 마감일이 없는(`expires_at` NULL, 응답 `expiresAt: null`) 상시 채용 공고만 나온다. 다른 조건과 함께 AND이고, `includeExpired`와 같이 보내도 마감일이 있는 공고는 나오지 않는다. `includeExpired`·`gapOnly`처럼 불리언으로 받는다 (12/21).
- 실시간 탭(`/api/postings/live`)은 NCS `R600020` 고정 + `keyword`만 받는다. 추천순은 적용하지 않는다.
- 실시간 공고 상세(12/22 WT-07): 목록 항목의 값에 `qualification`·`preference`·`preferenceCondition`·`process`·`disqualification`·`education`(글, 없으면 빈 값), `headcount`(없으면 null), `fields`(배열), `substitute`, `scrapId`(내 관심 공고 번호, 없으면 null), `fromSavedCopy`, `fetchedAt`, `stale`을 더한다. 긴 글은 칸마다 4,000자에서 자른다. 목록에서 빠졌거나 외부에서 받은 적이 없으면, 저장한 회원에게만 저장할 때의 복사본을 `fromSavedCopy: true`로 준다.
- 관심 공고 저장의 `reason`은 12/22부터 안 보내도 된다(빈 글자로 저장). 화면은 `reason`·`note`를 보내지도 보여 주지도 않고 PATCH 도 쓰지 않는다. 전에 적은 값은 DB에 남아 있다.
- `/api/scraps`는 등록 공고만 돌려주는 그대로다(12/22). `postingId`를 `job_posting` 번호로 쓰는 곳(내 일정의 공고 선택지 등)이 있어, 합친 목록은 `/api/saved-postings`로 따로 둔다.
- 공고 목록(JL03) 페이지: `page` 기본 0, `size` 기본 20(1~50). 로그인이 필요한 조건(`recommended`·`gapOnly`)을 비회원이 보내면 401 `UNAUTHORIZED`. 값 형식 검사가 로그인 확인보다 먼저다.
- `scrapped`(12/21): 공고 목록 항목과 상세(`GET /api/postings/{id}`)에 있다. 로그인한 회원이 관심 공고(`POST /api/scraps`)로 저장한 공고면 `true`, 아니면 `false`. 비회원·세션 무효면 늘 `false`이고 401을 내지 않는다.
- `aiSummary`(12/21 WT-07): 상세(`GET /api/postings/{id}`)에만 있다. 운영자가 일괄 생성한 AI 3줄 요약(줄바꿈 `\n` 으로 이은 글)이고 없으면 `null`. 운영자가 본문을 고치면 낡은 요약은 지워진다.
- `scrapId`(12/21 QA 2차): 상세(`GET /api/postings/{id}`)와 목록 항목, 실시간 목록 항목에 있다(목록은 12/22). 보는 회원이 저장한 관심 공고의 id이고, 저장 안 했거나 비회원이면 `null`이다(`scrapped`가 `true`일 때만 숫자). 상세 화면이 `DELETE /api/scraps/{id}`로 바로 취소할 때 쓴다. 취소하면 `scrap` 행과 저장할 때 자동으로 넣은 그 공고의 마감 일정(`user_schedule.source=SCRAP`)이 지워지고, 내 공고 관리(`application`)와 직접 만들거나 고친 일정은 그대로다. 목록 항목에는 없다.
- 공고 목록(JL03) 오류: 400 `INVALID_SORT`·`INVALID_CAREER`·`INVALID_REQUIREMENT_TYPE`(`REQUIRED`·`PREFERRED`·`ANY` 밖)·`TOO_MANY_SKILLS`(`skillId` 11개 이상)·`INVALID_PAGE`.
- 검수(JL05) 오류: 400 `INVALID_REVIEW_STATUS`·`INVALID_REQUIREMENT_TYPE`·`INVALID_PAGE`(목록 `size` 1~50)·`SKILL_NOT_FOUND`·`COMPETENCY_NOT_FOUND`·`SKILL_COMPETENCY_MISMATCH`(기술과 다른 역량을 함께 보냄). `skillId`를 보내면 역량은 그 기술의 역량을 쓰고, `competencyId`만 보내면 기술 없는 요구가 된다.
- 운영자 공고(JL18) 입력 (12/03 W0-08b 대조, `AdminPostingService` 기준): `title`·`company` 필수 1~255자(앞뒤 공백 제거), `jobRoleId` 필수·있는 직무, `careerCondition`은 `NEWCOMER`·`EXPERIENCED`·`ANY`(POST에서 생략하면 `ANY`), `sourceUrl`은 http(s) 주소 2048자 이하, `publishedAt`·`expiresAt`은 `YYYY-MM-DD`이고 마감일이 게시일보다 빠를 수 없다, `evalSplit`은 `TUNE`·`EVAL`·`NONE`(기본 `NONE`, ERD와 같음). POST에서 생략하거나 null·빈 문자열을 보내면 `NONE`으로 저장한다(12/03, `job_posting.eval_split` NOT NULL 기본 `NONE`). 응답의 `evalSplit`도 null이 아니다. 빈 문자열은 null로 본다. `provider`는 서버가 `MANUAL`로 넣는다.
- 운영자 공고(JL18) 부분 수정(PATCH): 보낸 필드만 바꾸고 안 보낸 필드는 그대로 둔다. null을 보내면 그 값을 지운다(필수 필드면 400, `evalSplit`은 `NONE`, `careerCondition`은 400). 바꾼 뒤의 공고 전체를 POST와 같은 규칙으로 다시 검사한다.
- 운영자 공고(JL18) 오류
  - 400 `INVALID_POSTING`: 위 입력 규칙 위반, 모르는 필드, 문자열이 아닌 값(`jobRoleId`만 숫자도 받는다), 날짜 형식 오류.
  - 404 `POSTING_NOT_FOUND`: 없는 공고 (상세·수정·삭제).
  - 409 `POSTING_EXTRACT_RUNNING`: 대기·진행 중(`PENDING`·`RUNNING`) AI 작업이 있는 공고의 `title`·`company`·`jobRoleId`·`body`를 바꿀 때. 마감일 등 나머지 필드는 바꿀 수 있다.
  - 409 `POSTING_HAS_REQUIREMENTS`: 추출된 요구 문장(검수 항목)이 있는 공고의 `body`를 바꿀 때. 인용 위치(`quote_start`·`quote_end`)가 본문 기준이라서다.
  - 409 `POSTING_IN_USE`: 스크랩·요구 문장·AI 작업 중 하나라도 연결된 공고를 지울 때.

### 2.9 홈 = JL12 (이인지)

| 메서드 | 경로 | 응답 |
|---|---|---|
| GET | `/api/home` | 200 최근 기록 3건, 진행 중 실험, 회고할 실험, 저장 공고 3건, 안내 문구(`FIRST_EXPERIENCE`·`NEED_CHECKIN` 등) |

- 구현 (W2-05, 12/02): 회원 전용, 비로그인·탈퇴 회원은 401 `UNAUTHORIZED`. 모든 목록은 로그인한 회원 것만 담는다. 목록이지만 페이지 형식이 아니라 영역별 배열을 한 객체에 담는다(홈 요약이라 페이지 이동이 없다). 설계 근거는 [홈 API 결정](inji0212/decisions/2026-12-02-홈-API.md).

```json
{
  "notices": [ { "code": "NEED_CHECKIN", "experienceId": 12, "experienceTitle": "팀 프로젝트 API 설계", "experienceDate": "2026-12-01" } ],
  "recentExperiences": [ { "id": 12, "doneDate": "2026-12-01", "type": "PROJECT", "task": "팀 프로젝트 API 설계" } ],
  "ongoingExperiments": [ { "id": 5, "task": "SQL 튜닝 따라 하기", "status": "PLANNED", "jobRoleName": "백엔드 개발자", "budgetMinutes": 60 } ],
  "retroExperiments": [ { "id": 4, "task": "화면 하나 접근성 점검", "status": "IN_PROGRESS", "jobRoleName": "프론트엔드 개발자", "budgetMinutes": 30 } ],
  "savedPostings": [
    { "postingId": 7, "title": "백엔드 신입 채용", "company": "회사", "expiresAt": "2026-12-20", "expired": false, "applicationStatus": "APPLIED", "applicationMemo": "서류 제출 완료" },
    { "postingId": 9, "title": "프론트엔드 인턴", "company": "회사", "expiresAt": null, "expired": false, "applicationStatus": null, "applicationMemo": null }
  ]
}
```

| 칸 | 규칙 |
|---|---|
| `notices` | 기록이 0건이면 `[{code:"FIRST_EXPERIENCE", experienceId:null, experienceTitle:null, experienceDate:null}]`. 아니면 내 체크아웃이 하나도 없는 가장 최근 기록(`doneDate`·`id` 내림차순) 1건에 `NEED_CHECKIN` + `experienceId`·`experienceTitle`(제목, 없으면 한 일 앞 100자)·`experienceDate`(12/22). 모든 기록에 체크아웃이 있으면 `[]`. 문구는 화면이 코드로 정한다 |
| `recentExperiences` | 최대 3건, `doneDate` 내림차순·`id` 내림차순 |
| `ongoingExperiments` | (제안, 확인 필요) `PLANNED`만. 최대 5건, 최근 수정(`updatedAt`) 내림차순·`id` 내림차순 |
| `retroExperiments` | (제안, 확인 필요) `IN_PROGRESS`만(회고 저장이 되는 상태). 최대 5건, 정렬은 위와 같다. 두 실험 목록은 겹치지 않는다. `COMPLETED`·`STOPPED`는 홈에 없다 |
| `savedPostings` | 최대 3건, 저장 시각 내림차순. `postingId`는 공고 id. 제목·회사는 `GET /api/scraps`처럼 저장할 때의 스냅샷이고, 등록 공고의 마감일은 공고의 지금 값이다(12/23 WT-07). `expired`는 `expiresAt`이 서울 기준 오늘보다 이전이면 `true`(마감일 없으면 `false`). `applicationStatus`·`applicationMemo`는 내 공고 관리(2.x `application`)에 같은 공고가 있을 때만 채운다: `applicationStatus`는 `PLANNED`·`APPLIED`·`INTERVIEW`·`OFFER`·`REJECTED` 중 하나이고 행이 없으면 `null`, `applicationMemo`는 행이 없거나 메모가 비어 있으면 `null`. 홈은 표시만 하고 수정은 `PUT /api/postings/{postingId}/application`(내 공고 관리)에서 한다 |

### 2.10 커뮤니티 = F1311·F1314·F1315 (이인지)

| 기능 ID | 메서드 | 경로 | 요청 | 응답 |
|---|---|---|---|---|
| F1311 | POST·DELETE | `/api/users/{id}/follow` | - | 201 `{userId, following, followerCount, followingCount}` / 204(이미 취소돼도 204). 자기 자신 409 `SELF_FOLLOW`, 중복 409 `ALREADY_FOLLOWING`, 없는·탈퇴 회원 404 `USER_NOT_FOUND` |
| F1311 | GET | `/api/users/{id}/followers` · `/api/users/{id}/followings` | page, size(1-50) | 200 페이지 `{content:[{id, nickname, followedAt}], page, size, totalElements}` 최근 팔로우 순 |
| F1314 | GET | `/api/posts?boardType=&jobRoleId=&keyword=&searchIn=&sort=` | - | 200 페이지. `searchIn`=`title_body`(기본, 제목+본문)·`title`(제목만)·`body`(본문만, 12/23), 그 밖은 400 `INVALID_SEARCH_IN`. `sort`=`latest`(기본)·`views`·`likes`, 그 밖은 400 `INVALID_SORT` |
| F1314 | POST | `/api/posts` | boardType, jobRoleId?, experimentId?, title, body, anonymous | 201 |
| F1314 | GET·PATCH·DELETE | `/api/posts/{id}` | - | 200 / 200 / 204 (작성자만 수정·삭제). 조회 응답에 `scrapCount`(스크랩 수, 12/22)가 있다. `POST /api/posts/{id}/scrap`은 200 `scrapped`, `scrapCount` |
| F1314 | POST | `/api/posts/{id}/like` | - | 200 `{liked, likeCount}` 누르면 추가, 다시 누르면 취소, 회원 |
| F1314 | POST | `/api/posts/{id}/report` | reason(`SPAM`·`ABUSE`·`SEXUAL`·`PRIVACY`·`OTHER`), memo? | 201 `{reported}` 회원. 사유 값이 다르면 400 `INVALID_REPORT_REASON`, 내 글 403 `CANNOT_REPORT_OWN_POST`, 중복 409 `ALREADY_REPORTED` |
| F1315 | GET·POST | `/api/posts/{id}/comments` | body, parentId?(답글) | 200 `visibleElements`(삭제된 자리를 뺀 댓글 수) 추가 / 201 |
| F1315 | PATCH·DELETE | `/api/comments/{id}` | body | 200 / 204 |
| F1315 | POST | `/api/comments/{id}/report` | reason, memo? | 201 `{reported}` 댓글·답글 신고, 회원 |
| F1314 | GET | `/api/posts/popular` | - | 200 배열(최대 3개, 목록 행과 같은 모양) 인기글, 공개 |
| F1314 | GET | `/api/users/me/post-activity` | - | 200 `{written, liked, commented, scrapped}` 내 활동 수, 회원 |
| F1314 | GET | `/api/users/me/posts?type=` | type, page, size(1-50) | 200 페이지 내 활동 글, 회원 |

- `boardType=REVIEW`이면 `jobRoleId`가 필수다. 이게 직무별 실험 후기다.
- 익명 글은 응답에서 작성자 정보를 빼고 보낸다.
- 탈퇴한 회원의 글·댓글은 남긴다. 작성자는 `"탈퇴한 사용자"`로 보내고 프로필 링크는 뺀다.
- 답글(12/21): 1단계다. `parentId` 에 답글을 주면 서버가 그 원댓글로 바꿔 저장한다. 다른 글의 댓글·없는 댓글 404 `COMMENT_NOT_FOUND`, 삭제된 원댓글 409 `COMMENT_DELETED`. 목록은 원댓글 오래된 순이고 각 원댓글 바로 뒤에 답글이 온다. 응답에 `parentId`(원댓글이면 null)·`deleted` 가 있다.
- 답글 상대(12/22): 답글에 단 답글이면 응답의 `replyTo`가 그 상대의 표시 이름이고, 그 밖에는 null 이다. 화면은 본문 앞에 `@이름`을 붙인다. 익명 글의 글쓴이면 `익명`, 탈퇴한 회원이면 `탈퇴한 사용자`. 닉네임을 바꾸면 새 이름으로 온다. 12/22 전에 쓴 답글은 상대 기록이 없어 null 이다.
- 댓글 삭제(12/21): 답글이 달린 원댓글은 `deleted: true`(본문 `""`, `author` null)로 자리만 남고, 마지막 답글이 지워지면 그 자리도 지운다. 글의 `commentCount` 는 삭제된 자리를 세지 않는다. 댓글 목록의 `totalElements` 는 자리까지 센 행 수다.
- 댓글 신고(12/21): 글 신고와 같은 사유(SPAM·ABUSE·SEXUAL·PRIVACY·OTHER)·메모 500자. 1인 1회 409 `ALREADY_REPORTED`, 내 댓글 403 `CANNOT_REPORT_OWN_COMMENT`, 삭제된 자리 404. 기록만 하고 숨기지 않는다. 근거: [댓글 답글·신고 기록](ares-0410/changes/2026-12-21-WT-07-댓글-답글-신고.md).
- 구현 (W3-02, 12/02): 결정 근거는 [게시판·댓글 API 결정](inji0212/decisions/2026-12-02-게시판-댓글-API.md).
  - 권한: GET(목록·상세·댓글 목록)은 공개(비로그인 가능). 작성·수정·삭제는 회원 + CSRF. 수정·삭제는 작성자만이고 남의 글·댓글은 403 `NOT_AUTHOR`(글이 공개라 404로 숨기지 않는다). 없는 글 404 `POST_NOT_FOUND`, 없는 댓글 404 `COMMENT_NOT_FOUND`.
  - `boardType`: `REVIEW`(실험 후기) · `MENTOR_QA`(멘토 Q&A) · `FREE`(자유). 그 밖은 400 `INVALID_BOARD_TYPE`. 글쓰기·답변 자격은 제한하지 않는다(MENTOR_QA 제한 확인 필요).
  - 작성자 `author`: `{id, nickname, mentor, withdrawn}`. 익명 글은 `author: null` + `anonymous: true`(서버가 뺀다). 탈퇴 회원은 `{id: null, nickname: "탈퇴한 사용자", mentor: false, withdrawn: true}`. `mentor`는 role이 `MENTOR`일 때 true(멘토 배지). 댓글에는 익명 칸이 없다. 다만 익명 글(`anonymous: true`)의 글쓴이가 쓴 댓글은 글과 같이 `author: null`로 보내고, 대신 댓글 응답의 `anonymousPostAuthor: true`로 "글쓴이 댓글"임을 알린다(서버가 뺀다, F1315, 12/07 결정, Figma S-24 확정안: 화면은 "익명"과 "글쓴이" 칩). 이 값은 익명 글의 글쓴이 댓글에서만 true이고 그 밖에는 false다. 다른 사람의 댓글은 그대로 `author`를 보내고, 글을 공개로 바꾸면 그 댓글에도 작성자가 나타난다. 본인에게는 `mine: true`라 수정·삭제 버튼이 보인다.
  - `mine`(상세·댓글): 지금 보는 회원이 작성자인지. 익명 글도 작성자 본인에게는 true라 수정·삭제 버튼을 보일 수 있다. 비로그인은 false.
  - 목록: 기본 최신순(`sort`, 아래 항목), `size` 기본 20·1~50. `keyword`는 앞뒤 공백을 지우고 제목·본문 부분 일치(`%`·`_`는 글자 그대로), 50자 이하. 400 `INVALID_PAGE`·`INVALID_KEYWORD`. 목록 행에는 본문이 없다.
  - 작성·수정 입력: title 1~100자(앞뒤 공백 제거), body 1~5000자, anonymous 기본 false. `REVIEW`인데 `jobRoleId`가 없으면 400 `JOB_ROLE_REQUIRED`, 없는 직무 404 `JOB_ROLE_NOT_FOUND`. `experimentId`는 내 `COMPLETED` 실험만: 없거나 남의 실험 404 `EXPERIMENT_NOT_FOUND`, 완료 전 409 `EXPERIMENT_NOT_COMPLETED`. 빈 칸·길이 초과는 400 `VALIDATION_FAILED`.
  - 수정(PATCH)은 작성 화면과 같은 칸을 모두 보낸다. `jobRoleId`·`experimentId`를 빼면 연결을 지운다(제안).
  - 삭제: 댓글도 함께 지운다. 연결된 실험은 남고, 글이 없어지면 실험 삭제(409 `EXPERIMENT_REFERENCED`)가 풀린다.
  - 댓글: 목록은 오래된 순, `size` 기본 50·1~50. body 1~1000자.
  - 상단 고정(12/21 QA): 작성·수정 본문의 `pinned`(선택). `true`는 운영자(ADMIN)만 보낼 수 있고 아니면 403 `PIN_ADMIN_ONLY`. 수정에서 `pinned`를 빼면 고정 상태를 그대로 두고, `false`면 푼다. 목록은 조건(게시판·직무·검색)에 맞는 고정 글을 먼저(나중에 고정한 글이 위) 보여 주고 그다음 `sort` 순(기본 최신순)이다. 목록·상세 응답에 `pinned`(boolean)가 들어간다. DB는 `post.pinned_at`(마이그레이션 `2026-12-21-post-pinned.sql`).
  - 목록 정렬(12/22, [기록](juhyung1/changes/2026-12-22-커뮤니티-목록-정렬.md), 스크랩순은 [같은 날 저녁](juhyung1/changes/2026-12-22-WT-07-저녁-화면-피드백-다섯-가지.md)에 뺐다): `sort`는 `latest`(최신순, 기본)·`views`(조회수순)·`likes`(좋아요순). 빼거나 빈 문자열이면 `latest`, 그 밖은 400 `INVALID_SORT`("sort 는 latest·views·likes 중 하나로 주세요."). 상단 고정 글은 어떤 정렬이든 맨 위이고(고정 글끼리는 나중에 고정한 글이 위), 나머지는 고른 값 내림차순, 같으면 최신순(`createdAt`)·`id` 내림차순이라 쪽을 넘겨도 순서가 흔들리지 않는다. 스크랩 수는 정렬에 쓰지 않고 응답에도 넣지 않는다. 인기글·내 활동 순서는 그대로다.
  - 사이드바 인기글·내 활동(12/21 QA, [기록](juhyung1/changes/2026-12-21-커뮤니티-사이드바.md)): 인기글(`/api/posts/popular`)은 최근 7일(서울 시각) 안에 쓴 공개 글 중 좋아요를 1개 이상 받은 글을 좋아요 많은 순(같으면 조회수·최신순)으로 3개까지 준다. 좋아요가 없으면 빈 배열, 고정 여부는 보지 않는다. 내 활동 `type`은 `WRITTEN`(내가 쓴 글)·`LIKED`(좋아요한 글)·`COMMENTED`(댓글 단 글)·`SCRAPPED`(스크랩한 글)이고 그 밖이거나 빠지면 400 `INVALID_ACTIVITY_TYPE`. 모든 게시판, 최신 글순, 남의 비공개 글은 빠지고 내 글은 공개 여부와 상관없이 들어간다. 댓글 단 글은 글 수로 센다. 비로그인은 401.
  - `visibility`: 새 글은 `PUBLIC`. `PRIVATE` 글은 공개 프로필(`GET /api/users/{id}`)처럼 목록에서 빠지고, 상세·댓글·수정·삭제는 작성자에게만 되고 남에게는 404 `POST_NOT_FOUND`다. `PRIVATE`로 바꾸는 API는 아직 없다(확인 필요).

```json
GET /api/posts?boardType=REVIEW&jobRoleId=1&keyword=API&sort=likes&page=0&size=20
200 {"content": [{"id": 7, "boardType": "REVIEW", "jobRoleId": 1, "jobRoleName": "백엔드", "title": "API 실험 후기", "anonymous": false,
      "author": {"id": 12, "nickname": "김멘토", "mentor": true, "withdrawn": false}, "commentCount": 2, "createdAt": "2026-12-02T21:00:00"}],
     "page": 0, "size": 20, "totalElements": 1}

POST /api/posts   {"boardType": "REVIEW", "jobRoleId": 1, "experimentId": 3, "title": "API 실험 후기", "body": "...", "anonymous": true}
201 Location: /api/posts/8
    {"id": 8, "boardType": "REVIEW", "jobRoleId": 1, "jobRoleName": "백엔드", "experimentId": 3, "title": "API 실험 후기", "body": "...",
     "anonymous": true, "author": null, "mine": true, "commentCount": 0, "createdAt": "...", "updatedAt": "..."}

GET /api/posts/9/comments
200 {"content": [{"id": 4, "postId": 9, "author": {"id": null, "nickname": "탈퇴한 사용자", "mentor": false, "withdrawn": true},
      "body": "도움이 됐어요", "mine": false, "createdAt": "...", "updatedAt": "..."}], "page": 0, "size": 50, "totalElements": 1}

POST /api/posts/9/comments   {"body": "저도 해 볼게요"}   → 201 Location: /api/comments/5 + 댓글 한 건
PATCH /api/comments/5        {"body": "고쳤어요"}           → 200 댓글 한 건 / 남의 댓글 403 NOT_AUTHOR
```

### 2.11 챌린지 = F1312·F1313 (임주형)

| 기능 ID | 메서드 | 경로 | 요청 | 응답 | 권한 |
|---|---|---|---|---|---|
| F1312 | GET | `/api/challenges` | - | 200 배열 (페이지 아님, 진행 중 → 시작 전 → 끝남 순) | 로그인 |
| F1312 | POST | `/api/challenges` | multipart: title, description, jobRoleId, startDate, endDate, targetCount, image | 201 | ADMIN |
| F1312 | GET·DELETE | `/api/challenges/{id}` | - | 200 / 204 (소프트 삭제) | 로그인 / ADMIN |
| F1312 | PUT | `/api/challenges/{id}/image` | multipart: image (필수) | 200 챌린지 상세. 이미지만 바꾸고 참여·인증은 그대로, 옛 파일은 커밋 뒤에 지움 | ADMIN |
| F1312 | POST | `/api/challenges/image-drafts` | title, description, jobRoleId | 200 AI가 만든 이미지 바이트(`Cache-Control: no-store`, `X-Content-Type-Options: nosniff`). 서버에 저장하지 않으며, 화면이 받은 그림을 등록의 image로 보냄. 15초 안팎 걸림 | ADMIN |
| F1313 | POST·DELETE | `/api/challenges/{id}/participation` | - | 201 / 204 | 로그인 |
| F1313 | POST·DELETE | `/api/challenges/{id}/certifications` | activityType, activityId (DELETE는 쿼리) | 201 / 204, 달성도 반환 | 로그인 |
| F1312 | GET | `/api/challenges/images/{name}` | - | 200 이미지 | 로그인 |

- 이미지는 jpg·png·webp, 5MB 이하. 파일명은 서버가 새로 짓는다.
- ADMIN 확인은 컨트롤러가 한다. ADMIN이 아니면 403 `FORBIDDEN`. 요청 전체가 6MB를 넘으면 413 `CONTENT_TOO_LARGE`.
- 오류 (12/03 W0-08b 대조로 정리):
  - 등록: 400 `INVALID_TITLE`·`INVALID_DESCRIPTION`·`JOB_ROLE_NOT_FOUND`·`INVALID_PERIOD`·`INVALID_TARGET_COUNT`·`IMAGE_TOO_LARGE`·`INVALID_IMAGE`·`INVALID_IMAGE_TYPE`.
  - 이미지 교체: 400 `IMAGE_REQUIRED`(파일 없음·빈 파일)·`IMAGE_TOO_LARGE`·`INVALID_IMAGE`·`INVALID_IMAGE_TYPE`.
  - AI 이미지: 400 `INVALID_TITLE`·`INVALID_DESCRIPTION`·`JOB_ROLE_NOT_FOUND`, 409 `AI_IMAGE_IN_PROGRESS`(같은 운영자의 요청이 만드는 중), 502 `AI_UNAVAILABLE`·`AI_INVALID_OUTPUT`, 503 `AI_NOT_CONFIGURED`. 기록은 `ai_job`(feature `CHALLENGE_IMAGE`)에 남고 재시도 API로는 다시 만들 수 없다(409 `AI_JOB_NOT_RETRYABLE`).
  - 공통: 404 `CHALLENGE_NOT_FOUND`(삭제된 챌린지 포함), 이미지 404 `IMAGE_NOT_FOUND`.
  - 참여: 409 `CHALLENGE_ENDED`·`ALREADY_JOINED`. 참여 취소: 404 `NOT_JOINED`.
  - 인증: 400 `INVALID_ACTIVITY_TYPE`(`CHECKIN`·`EXPERIMENT` 밖), 404 `ACTIVITY_NOT_FOUND`(내 활동이 아님), 409 `NOT_JOINED`·`CHALLENGE_NOT_ONGOING`·`EXPERIMENT_NOT_COMPLETED`·`ACTIVITY_OUT_OF_PERIOD`·`ACTIVITY_IN_FUTURE`(오늘 이후 날짜, 12/03)·`ALREADY_CERTIFIED`. 달성 수와 인증 내역은 날짜가 오늘(Asia/Seoul) 이후인 체크아웃을 세지 않는다. 인증 취소: 404 `CERTIFICATION_NOT_FOUND`, 409 `NOT_JOINED`·`CHALLENGE_NOT_ONGOING`.
- 인증은 내 체크아웃(그 날짜) 또는 완료한 실험(회고 저장일)이 기간 안일 때, 진행 중인 챌린지에서만. 자세한 규칙: [챌린지 API 결정](juhyung1/decisions/2026-12-02-챌린지-API-A-03.md) (12/02)

### 2.12 서버 상태

| 메서드 | 경로 | 응답 | 권한 |
|---|---|---|---|
| GET | `/api/health` | 200 `{"status": "UP"}` | 공개 |

- 서버가 떠 있는지만 확인하는 용도다(`HealthController`). 화면 기능이 아니라서 위 목록에는 넣지 않았다.

### 2.13 팀 초대·작업 피드백 = JL11 (유예린)

모두 회원 전용이다(`SecurityConfig` 변경 없음). 설계는 [JL11 설계](ares-0410/decisions/2026-12-04-JL11-팀-초대-피드백-설계.md), 변경 기록은 [팀 초대·작업 피드백 A안](ares-0410/changes/2026-12-04-팀-초대-피드백-A.md)이다.

| 메서드 | 경로 | 요청 | 응답 |
|---|---|---|---|
| POST | `/api/teams` | `name`(1~30자) | 201 `TeamResponse`. 이미 팀이 있으면 409 `ALREADY_IN_TEAM` |
| POST | `/api/teams/join` | `inviteCode`(8자) | 200 `TeamResponse`. 없는 코드 404 `INVITE_CODE_NOT_FOUND`, 이미 팀 있음 409 `ALREADY_IN_TEAM`, 정원 초과 409 `TEAM_FULL` |
| GET | `/api/teams/me` | - | 200 `TeamResponse`. 팀이 없으면 200과 빈 본문(JSON `null`이 아니라 본문이 없다. 12/12 변경, 이전에는 404 `NOT_IN_TEAM`). 클라이언트는 빈 본문·`null`·옛 404를 모두 팀 없음으로 읽는다. 이 API만 바뀌었고 아래 공유·공유 목록 등은 팀이 없으면 계속 404 `NOT_IN_TEAM`이다 |
| DELETE | `/api/teams/me/membership` | - | 204 (팀이 없어도 204). 마지막 팀원이 나가면 팀·공유·피드백을 지운다 |
| POST | `/api/users/{id}/team-invitation` | - | 204. 상대에게 `TEAM_INVITED` 알림이 간다(12/23). 404 `NOT_IN_TEAM`·`USER_NOT_FOUND`, 409 `SELF_INVITE`·`INVITEE_IN_TEAM`·`TEAM_FULL`·`ALREADY_INVITED` |
| POST | `/api/team-invitations/{알림 id}/accept` | - | 200 `TeamResponse`. 404 `INVITATION_NOT_FOUND`(남의 초대 포함), 409 `ALREADY_IN_TEAM`·`TEAM_FULL`·`INVITATION_EXPIRED` |
| DELETE | `/api/team-invitations/{알림 id}` | - | 204. 거절하면 초대 알림을 지운다. 404 `INVITATION_NOT_FOUND` |
| POST | `/api/teams/me/shares` | `experienceId` | 201 `{experienceId, shared: true}`. 팀 없음 404 `NOT_IN_TEAM`, 남의·없는 경험 404 `EXPERIENCE_NOT_FOUND`, 이미 공유 409 `ALREADY_SHARED` |
| DELETE | `/api/teams/me/shares/{experienceId}` | - | 204 (이미 꺼져 있어도 204). 남의·없는 경험 404 `EXPERIENCE_NOT_FOUND` |
| GET | `/api/teams/me/shares` | page, size(1-50) | 200 페이지 `{content:[SharedItem], page, size, totalElements}`, 최근 공유 순. 팀 없음 404 `NOT_IN_TEAM` |
| GET | `/api/experiences/{id}/feedbacks` | - | 200 `{shared, items:[FeedbackItem]}`. 주인·같은 팀의 지금 팀원만. 그 밖은 404 `EXPERIENCE_NOT_FOUND` |
| POST | `/api/experiences/{id}/feedbacks` | `body`(1~500자) | 201 `FeedbackItem`. 내 기록 403 `OWN_EXPERIENCE`. 공유 안 된·다른 팀·없는 경험 404 `EXPERIENCE_NOT_FOUND` |
| PATCH | `/api/feedbacks/{id}` | `body`(1~500자) | 200 `FeedbackItem`(12/21). 쓴 사람이 지금 볼 수 있는 피드백만 고친다(팀을 나갔거나 공유가 꺼졌으면 404 `FEEDBACK_NOT_FOUND`). 볼 수 있는 다른 사람은 403 `NOT_AUTHOR`, 볼 수 없는 사람은 404. 채택된 피드백은 409 `FEEDBACK_ADOPTED`. 글이 그대로면 바꾸지 않는다 |
| DELETE | `/api/feedbacks/{id}` | - | 204. 쓴 사람은 언제나 지운다. 볼 수 있는 다른 사람은 403 `NOT_AUTHOR`, 볼 수 없는 사람·없는 피드백은 404 `FEEDBACK_NOT_FOUND` |
| POST | `/api/feedbacks/{id}/adoption` | - | 200 `FeedbackItem`(이미 채택돼도 200). 주인이 아니고 볼 수 있으면 403 `NOT_OWNER`, 볼 수 없으면 404 `FEEDBACK_NOT_FOUND` |
| DELETE | `/api/feedbacks/{id}/adoption` | - | 204 (채택돼 있지 않아도 204). 오류는 위와 같다 |

```json
POST /api/teams   {"name": "백엔드 스터디"}
201 {"id": 1, "name": "백엔드 스터디", "inviteCode": "ABCD2345", "memberCount": 1,
     "members": [{"id": 12, "nickname": "가나다", "me": true}]}

GET /api/teams/me/shares?page=0&size=20
200 {"content": [{"experienceId": 5, "owner": {"id": 12, "nickname": "가나다"}, "doneDate": "2026-12-02", "type": "PROJECT",
      "task": "회원 API 만들기", "competencies": [{"competencyId": 1, "name": "REST API 설계", "level": 2}],
      "feedbackCount": 2, "mine": true}], "page": 0, "size": 20, "totalElements": 1}

GET /api/experiences/5/feedbacks
200 {"shared": true, "items": [{"id": 3, "author": {"id": 14, "nickname": "라마바", "withdrawn": false, "left": false},
      "body": "에러 코드를 표로 정리하면 더 보여요.", "adopted": false, "createdAt": "2026-12-03T09:00:00", "mine": false,
      "updatedAt": null}]}
```

(예시 닉네임·코드는 가짜 값이다.)

- 1인 1팀이다. 만들기·합류·공유는 `users` 행을 `FOR UPDATE`로 잠그고 ACTIVE를 다시 확인한다(탈퇴와 겹치면 401). 같은 사람이 동시에 두 번 합류하면 한 번만 되고 나머지는 409 `ALREADY_IN_TEAM`이다.
- 서버가 검사한다(DB CHECK 없음): 팀 이름 1~30자(앞뒤 공백 제거), 피드백 1~500자, 초대 코드는 `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` 32글자 중 8자(0·O·1·I 제외, 입력은 소문자도 받아 대문자로 바꿈). 코드는 `SecureRandom`으로 만들고 겹치면 다시 만든다. 만료 없음, 정원 10명, 합류 시도 횟수 제한 없음. 형식이 틀린 입력은 400 `VALIDATION_FAILED`(`fieldErrors`).
- 이미 팀이 있는 사람이 합류를 요청하면 코드를 찾기 전에 409 `ALREADY_IN_TEAM`이다(코드를 바꿔 넣어 다른 팀을 알아내지 못하게 한다).
- `TeamResponse`는 `{id, name, inviteCode, memberCount, members:[{id, nickname, me}]}`다. 만들기·합류·조회가 같은 모양이다(설계서의 만들기 응답 `{id, name, inviteCode, memberCount}`의 상위집합).
- 공유된 작업 목록과 피드백 읽기·쓰기는 **지금** 같은 팀의 팀원에게만 열린다. 팀을 나가면 바로 404다. 공유를 끄면 팀원에게는 404이고 주인은 계속 볼 수 있다.
- 팀원에게 보이는 것은 한 일(`task`)·날짜·종류·역량 태그뿐이다. 체크아웃·결과물 링크·이름·아이디는 응답에 없다. 사람은 닉네임으로만 나온다.
- 피드백 목록: 주인은 그 경험에 달린 피드백을 모두 보고, 팀원은 자기 팀에 달린 것만 본다. 작성 순(오래된 것부터). `shared`는 그 경험이 지금 내 팀에 공유 중인지다. `author`는 `{id, nickname, withdrawn, left}`이고 탈퇴한 사람은 `{id: null, nickname: "탈퇴한 사용자", withdrawn: true, left: false}`다. `left`(12/12 추가)는 작성자가 **그 피드백이 쓰인 팀**의 팀원이 아닌지다. 팀을 나갔으면 다른 팀에 들어갔어도 `true`이고, 탈퇴한 사람은 `withdrawn`으로만 나타내 `false`다. 피드백 작성·채택 응답의 `author`에도 같은 칸이 있다. 옛 서버 응답처럼 칸이 없으면 화면은 `false`로 읽는다. `mine`은 내가 쓴 것인지다.
- 채택은 **표시만** 한다. 분석 점수·근거·AI 브리핑에는 반영하지 않는다(경험 상세 S-08의 "채택한 피드백"에만 보인다). 작성자가 피드백을 지우면 채택도 함께 사라진다.
- 피드백 수정(12/21): 작성자가 글을 고치면 `updatedAt`이 채워지고 화면은 "(수정됨)"을 붙인다(고친 적 없으면 `null`). 채택된 피드백은 주인이 채택한 글이 바뀌지 않게 409 `FEEDBACK_ADOPTED`로 막는다(주인이 채택을 취소하면 다시 고칠 수 있다). 앞뒤 공백을 떼고 저장하며, 글이 그대로면 `updatedAt`을 바꾸지 않는다. 고쳐도 알림은 새로 보내지 않는다.
- 팀을 나가면 내 공유는 모두 취소되고 내가 쓴 피드백은 남는다. 마지막 팀원이 나가면 팀·공유·피드백이 지워진다(채택한 피드백도 함께 사라진다). 경험을 지우면 그 공유·피드백도 함께 지워진다. 회원 탈퇴는 이인지 PR(#158)의 삭제 순서를 따른다.
- 설계서에 없던 선택(12/04 유예린): `ALREADY_SHARED`(409)를 새로 두었고, 나가기·공유 취소·채택 취소는 되풀이해도 204(채택은 200)로 한다. 피드백 삭제는 쓴 사람이면 팀을 나갔어도 허용한다.
- 알려진 한계: 마지막 팀원이 나가면 팀이 지워지면서, 먼저 나간 팀원의 경험에 달려 채택돼 있던 피드백도 함께 지워진다. 마지막 팀원이 탈퇴하면 빈 팀이 남는다(이인지 PR #158의 테스트가 이 동작을 확인한다).

### 2.14 멘토 읽기 전용 공유 = JL15 (유예린)

링크 하나로 분석 결과 한 건(직무 1개)을 멘토가 로그인 없이 읽게 한다. 만들기·목록·회수·다시 만들기는 회원 전용이고 CSRF가 필요하다. 읽기(`GET /api/shared/{token}`)만 공개다. 설계는 [JL15·JL16 설계](ares-0410/decisions/2026-12-04-JL15-JL16-설계.md) 2절, 변경 기록은 [JL15 멘토 읽기 전용 공유](ares-0410/changes/2026-12-05-JL15-멘토-공유.md)다.

| 메서드 | 경로 | 요청 | 응답 |
|---|---|---|---|
| POST | `/api/shares` | `analysisId`, `jobRoleId`, `includeExperiences`(기본 false), `showNickname`(기본 false), `expiresInDays`(1·7·30, 기본 7) | 201 `{id, token, sharePath, expiresAt}`. `token`은 **이 응답에서만** 보인다. 400 `VALIDATION_FAILED`·`INVALID_EXPIRY`, 404 `ANALYSIS_NOT_FOUND`·`JOB_ROLE_NOT_FOUND`(남의 분석 포함), 409 `ANALYSIS_INVALIDATED`·`SHARE_LIMIT` |
| GET | `/api/shares` | page, size(1-50) | 200 페이지 `{content:[ShareItem], page, size, totalElements, openCount}`, 최근 만든 순. 토큰·분석 id는 없다. 항목에 `copyable`(열려 있고 복호화되는 링크)과 `maskedLink`(`/shared/••••••••끝4글자`, 복사 불가면 null)가 있다. `openCount`는 쪽과 상관없이 열려 있는(회수·만료 아닌) 공유 전체 수다. 400 `INVALID_PAGE` |
| DELETE | `/api/shares/{id}` | - | 204 (이미 회수·만료돼도 204). 남의 것·없는 것은 404 `SHARE_NOT_FOUND` |
| POST | `/api/shares/{id}/renew` | `expiresInDays`(1·7·30, 본문이 없으면 7) | 201 `{id, token, sharePath, expiresAt}`. 한 트랜잭션에서 옛 링크를 회수하고 같은 설정(분석·직무·근거 경험·닉네임)으로 새 링크를 만든다. 400 `INVALID_EXPIRY`, 404 `SHARE_NOT_FOUND`(남의 것 포함), 409 `ANALYSIS_INVALIDATED`·`SHARE_LIMIT` |
| POST | `/api/shares/{id}/extend` | `days`(1·7·30, 필수) | 200 `{id, status:"OPEN", expiresAt}`. 같은 링크(같은 주소)의 만료를 늘린다. 새 만료 = max(지금, 현재 만료) + days, 지금부터 최대 90일. 만료된 링크도 다시 열린다(열린 5개 한도 적용). 400 `INVALID_EXPIRY`·`VALIDATION_FAILED`, 404 `SHARE_NOT_FOUND`(남의 것 포함), 409 `SHARE_REVOKED`·`EXTEND_LIMIT`·`SHARE_LIMIT` |
| GET | `/api/shares/{id}/url` | - | 200 `{id, sharePath}`(`Cache-Control: no-store`). 열려 있는 내 링크의 `/shared/토큰`. 화면에 보이지 않고 클립보드로만 쓴다. 404 `SHARE_NOT_FOUND`(남의 것 포함), 409 `SHARE_NOT_OPEN`(회수·만료)·`SHARE_NOT_COPYABLE`(예전 링크·키 없음·복호화 실패) |
| GET | `/api/shared/{token}` | - | 200 `SharedAnalysisResponse`(아래). 헤더 `Cache-Control: no-store`, `X-Robots-Tag: noindex`, `Referrer-Policy: no-referrer`. 404 `SHARE_NOT_FOUND`(없음·회수·형식 틀림을 구분하지 않음), 410 `SHARE_EXPIRED`, 410 `SHARE_UNAVAILABLE`(근거가 지워진 분석) |

```json
POST /api/shares   {"analysisId": 7, "jobRoleId": 1, "includeExperiences": true, "showNickname": false, "expiresInDays": 7}
201 {"id": 3, "token": "<43자 URL-safe 무작위 값>", "sharePath": "/shared/<token과 같은 값>", "expiresAt": "2026-12-12T10:00:00"}

GET /api/shares?page=0&size=50
200 {"content": [{"id": 3, "jobRole": {"id": 1, "name": "백엔드"}, "status": "OPEN", "expiresAt": "2026-12-12T10:00:00",
      "createdAt": "2026-12-05T10:00:00", "lastViewedAt": null, "viewCount": 0, "includeExperiences": true, "showNickname": false}],
     "page": 0, "size": 50, "totalElements": 1, "openCount": 1}

GET /api/shared/<token>
200 {"jobRoleName": "백엔드", "periodStart": "2026-11-22", "periodEnd": "2026-12-05", "status": "CURRENT",
     "experienceScore": 35.7, "preferenceScore": 75.0, "quadrant": "EXPAND_EXPERIENCE", "holdReason": null, "evidenceCount": 2,
     "sharedBy": "익명의 탐색자", "expiresAt": "2026-12-12T10:00:00",
     "experiences": [{"doneDate": "2026-12-02", "type": "PROJECT", "task": "회원 API 만들기",
                      "competencies": [{"name": "REST API 설계", "level": 2}]}]}
```

(예시 값은 가짜다.)

- **열린 개수(`openCount`)**: 목록은 만든 순 쪽(최대 50건)이라 기록이 50건을 넘으면 열려 있는 링크가 첫 쪽 밖에 있을 수 있다. 그래서 "열려 있는 링크 N개"와 만들기 모달의 한도(5개) 판단은 받은 쪽의 항목을 세지 않고 `openCount`를 쓴다. 만들기·다시 만들기의 5개 한도 검사(409 `SHARE_LIMIT`)와 같은 조건(회수되지 않았고 만료되지 않음)으로 사용자 전체를 센다. 어느 쪽을 요청해도 같은 값이고, 응답 한 번에서 목록과 같은 시각을 기준으로 센다. 본인 것만 센다.
- **토큰**: `SecureRandom` 32바이트를 URL-safe Base64(패딩 없음) 43자로 만든다. 서버에는 SHA-256 16진수 64자(`token_hash`, UNIQUE)만 저장하고 원문은 만들기·다시 만들기 응답에만 실린다. `SHARE_TOKEN_KEY`가 있으면 토큰을 AES-256-GCM으로 암호화한 `token_enc`도 저장해 주인이 `/url`로 언제든 복사한다(없거나 예전 링크는 복사 불가, `renew`로 새로 만든다). 화면에는 끝 4글자만 보인다. 응답 객체의 `toString`은 토큰을 가린다.
- **공개 조회**: 43자 URL-safe가 아니면 DB를 보지 않고 404. 해시로 찾아 회수(404) → 만료(410) → 분석 상태 순서로 본다. 회수가 만료보다 앞서므로 회수한 링크는 만료 뒤에도 404다. 열 때마다 `view_count`와 `last_viewed_at`이 오른다. 세션·쿠키(`Set-Cookie`)를 만들지 않는다(주인이 로그인한 채 열어도 같다). 서버 로그에 토큰 원문을 남기지 않는다.
- **보안 체인**: `GET /api/shared/*`는 전용 체인(`SharedLinkSecurityConfig`, 세션 없음·CSRF 끔·요청 캐시 끔)이 맡는다. 메인 체인의 CSRF 처리기는 모든 응답에 `XSRF-TOKEN` 쿠키를 붙이므로 같은 체인에 두면 "쿠키를 만들지 않는다"를 지킬 수 없다. 그 경로의 `POST`·`PUT`·`PATCH`·`DELETE`는 메인 체인으로 가서 비회원은 403, 한 단계를 넘는 경로(`/api/shared/a/b`)는 401이다.
- **공개 필드(허용 목록)**: 위 예시의 키가 전부다. `experiences`는 `includeExperiences`를 켠 경우에만 오고, 아니면 빈 배열이 아니라 키 자체가 없다. 근거 경험은 날짜·종류·한 일·역량 이름과 수준뿐이다(경험 id·체크아웃·결과물 링크 없음). `sharedBy`는 `showNickname`을 켠 경우 닉네임, 아니면 "익명의 탐색자". AI 브리핑 문장, 분석 id·공유 id·회원 id, 실명, 로그인 아이디는 응답에 담을 칸이 없다. 점수·4분면은 분석 스냅샷의 값이고 공유가 다시 계산하지 않는다.
- **상태**: `status`는 `CURRENT` 또는 `STALE`이다. 공유한 뒤 근거 경험이 고쳐지면 `STALE`이고 화면이 "작성 뒤 기록이 바뀌었어요" 띠를 보인다. 근거 경험이 지워져 분석이 `INVALIDATED`가 되면 조회는 410 `SHARE_UNAVAILABLE`이고, 만들기·다시 만들기는 409 `ANALYSIS_INVALIDATED`다. `STALE` 분석은 공유할 수 있다. 목록의 `status`는 `OPEN`·`EXPIRED`·`REVOKED`다.
- **열린 개수**: 회원당 열려 있는(회수·만료 아닌) 공유는 5개까지, 넘으면 409 `SHARE_LIMIT`. 다시 만들기는 옛 행을 먼저 회수한 뒤 세므로, 열린 5개 중 하나를 다시 만드는 것은 `SHARE_LIMIT`이 아니다. 새 링크를 못 만들면(409) 옛 링크의 회수도 되돌아간다.
- **동시성**: 만들기·다시 만들기·회수는 `users` 행 `FOR UPDATE`로 잠그고 ACTIVE를 다시 확인한 뒤(탈퇴와 겹치면 401) `share_link` 행을 잠근다. 탈퇴·팔로우·팀과 같은 순서다. 같은 회원이 동시에 만들어도 열린 개수는 5개를 넘지 않는다. 공개 조회는 이 잠금에 끼지 않는다.
- **삭제 연쇄**: 회원 탈퇴는 `share_link`를 먼저 지운다(이후 링크는 404). 경험을 지워도 공유 행은 남고 분석이 `INVALIDATED`가 되면 조회가 410이다.
- **오류 코드(새로 생김, 화면 문구는 `shareRules.js`의 `SHARE_ERROR_MESSAGES`, mock은 `mock/shareStore.js`)**: `INVALID_EXPIRY`·`INVALID_PAGE`(400), `ANALYSIS_NOT_FOUND`·`JOB_ROLE_NOT_FOUND`·`SHARE_NOT_FOUND`(404), `ANALYSIS_INVALIDATED`·`SHARE_LIMIT`(409), `SHARE_EXPIRED`·`SHARE_UNAVAILABLE`(410).
- 설계서에 없던 선택(12/05 유예린): `sharePath` 필드(서버가 `/shared/토큰`을 주고 화면이 현재 주소를 붙여 전체 링크를 만든다), 다시 만들기 대상에 회수·만료된 행 포함, 분석이 지워진 경우도 410 `SHARE_UNAVAILABLE`, 목록 쪽 번호가 틀리면 400 `INVALID_PAGE`.
- 호출 횟수 제한은 두지 않았다(256비트 무작위라 추측이 불가능하다는 설계 판단). 링크를 가진 사람은 누구나 열 수 있다는 점은 짧은 만료(기본 7일)·회수·열람 횟수 표시로 다룬다.

### 2.15 알림 = WD-01 (이인지)

**구현됨**(12/05, WD-01 알림 API PR). 5개 API 모두 구현했고 테스트가 있다. 값 중 "결정 대기"는 이인지가 정하고 "확인 필요"는 팀원 확인이 필요하다. 알림을 만드는 쪽(이벤트 6종·`AFTER_COMMIT` 리스너·`notification` 테이블)은 이미 master에 있다([알림 기반](inji0212/changes/2026-12-04-WD-01-알림-기반.md)). 이 절은 그 알림을 읽는 API이고, 실시간 방식의 선택 이유는 [알림 API·SSE 결정](inji0212/decisions/2026-12-05-WD-01-알림-API-SSE.md)에 있다.

| 메서드 | 경로 | 요청 | 응답 |
|---|---|---|---|
| GET | `/api/notifications` | `page`(기본 0), `size`(기본 20, 1~50), `unreadOnly`(기본 false) | 200 페이지 `{content:[NotificationItem], page, size, totalElements}`. 최신순(`createdAt` 내림차순, 같으면 `id` 내림차순). 400 `INVALID_PAGE` |
| GET | `/api/notifications/unread-count` | - | 200 `{"count": 3}` |
| PATCH | `/api/notifications/{id}/read` | - (본문 없음) | 200 `NotificationItem`(읽음 처리 뒤 모양). 이미 읽음이면 바꾸지 않고 그대로 200(멱등). 404 `NOTIFICATION_NOT_FOUND`(남의 것·없는 것). CSRF 필요 |
| PATCH | `/api/notifications/read-all` | - (본문 없음) | 200 `{"updatedCount": 3}`(이번에 읽음 처리한 건수, 안 읽은 게 없으면 0). CSRF 필요 |
| GET | `/api/notifications/stream` | - | 200 `text/event-stream`. 이벤트 형식은 아래 "실시간(SSE)" |

- **로그인한 본인 알림만**: 다섯 API 모두 `/api/**` 규칙으로 로그인이 필요하고(비로그인 401 `UNAUTHORIZED`), 조회·수정 조건에 `user_id = 로그인 회원 id`가 들어간다. 남의 알림 id와 없는 id는 구분하지 않고 둘 다 404다(1.4의 "타인의 자원 404, 존재 여부를 숨긴다"와 같은 관례. 경험 기록·스크랩·공유 링크와 같다). 탈퇴한 회원의 세션은 `CurrentUser.requireId`에서 401이다.
- **CSRF**: 상태를 바꾸는 `PATCH` 둘은 1.1의 CSRF 규칙을 따른다(쿠키 `XSRF-TOKEN` → 헤더 `X-XSRF-TOKEN`, 없으면 403 `FORBIDDEN`). `GET`(목록·`unread-count`·`stream`)은 CSRF 대상이 아니다.
- **쪽·값 검사**: `page`는 0 이상, `size`는 1~50이고 벗어나면 400 `INVALID_PAGE`(다른 목록 API와 같은 코드·범위). `page`·`size`가 숫자가 아니거나 `unreadOnly`가 `true`·`false`가 아니면 Spring 기본 형식 오류 처리로 400이고 코드는 `BAD_REQUEST`다(`GlobalExceptionHandler.handleExceptionInternal`이 상태 이름을 코드로 쓴다. 코드를 읽고 정한 것이라 구현 때 테스트로 확인한다). 새 코드는 만들지 않는다.
- **보관 기간**: 만든 지 90일이 지난 알림은 서버가 매일 새벽 3시 30분(서울)에 지운다(`created_at` 기준, 1000건씩 나눠 지움). 지우기 전까지는 목록에 보일 수 있으므로 화면은 90일을 가정하지 않는다.
- **마감 D-1 알림**: 서버가 매일 오전 9시(서울)에 "내일 날짜(`schedule_date`)인 내 일정(2.18)"마다 `DEADLINE_D1` 알림을 한 건 만든다(12/04 회의 결정, 일정 날짜 기준). 일정에 공고가 연결돼 있으면 `targetType=POSTING`·`targetId=공고 id`, 연결이 없으면 `targetType=SCHEDULE`·`targetId=일정 id`다. 같은 일정·같은 날짜는 `dedupe_key`(`DEADLINE_D1:{일정 id}:{날짜}`)로 한 번만 만들고, 날짜를 옮긴 일정은 새 날짜 하루 전에 다시 알린다. 일정 종류(`DEADLINE`·`INTERVIEW`·`ETC`)와 상관없이 내일 일정이면 모두 알린다. 탈퇴한 회원은 제외한다. 오전 9시가 지난 뒤에 내일 일정을 새로 만들면 그 알림은 만들어지지 않는다.
- **중복 방지**: `FEEDBACK_ADOPTED`는 피드백 한 건당(`FEEDBACK_ADOPTED:{피드백 id}`), `FOLLOWED`는 팔로워와 팔로우 당한 사람 한 쌍당(`FOLLOWED:{팔로워 id}:{팔로우 당한 사람 id}`) 알림을 한 번만 만든다. 채택을 취소했다가 다시 하거나, 팔로우를 취소했다가 다시 해도 알림은 늘지 않는다. 90일 정리로 이전 알림이 지워진 뒤에 다시 팔로우하면 새 알림이 한 번 더 갈 수 있다.
- **읽음 처리 시각**: `readAt`은 처음 읽은 시각이다. 이미 읽은 알림을 다시 `PATCH`해도 `readAt`을 덮어쓰지 않는다. 읽음을 되돌리는 API는 없다.

#### NotificationItem

| 필드 | 설명 |
|---|---|
| `id` | 알림 id |
| `type` | 알림 종류. 아래 값 8개 |
| `targetType`, `targetId` | 알림이 가리키는 대상. 이동할 경로는 서버가 주지 않고 프론트가 이 둘로 만든다 |
| `actorId` | 알림을 일으킨 회원 id. AI 작업·마감처럼 사람이 없으면 `null` |
| `actorNickname` | 행위자의 지금 닉네임(`users`와 조인). 탈퇴한 회원이면 `"탈퇴한 사용자"`, `actorId`가 `null`이면 `null`. 알림 문구(`message`)에는 닉네임을 넣지 않는다 |
| `message` | 알림을 만들 때 저장한 고정 문구(`NotificationMessages`). AI 작업 알림은 기능 이름이 들어간다: 성공 `○○ 결과가 준비됐어요.`, 실패 `○○ 작업이 실패했어요. 다시 시도해 주세요.` (○○: `BRIEFING` 직무 분석 브리핑 · `EXPERIMENT` 실험 제안 · `RETRO` 회고 코칭 · `SKILL_TAG` 역량 추천 · `COVER_DRAFT` 자소서 초안 · `COVER_REVIEW` 자소서 첨삭 · `COVER_REWRITE` 자소서 다시 쓰기 · `POSTING_HELPER` 공고 도우미). 그 밖의 기능(`EXTRACT` 등)은 `AI 작업이 완료됐어요.` / `AI 작업이 실패했어요. 다시 시도해 주세요.` |
| `readAt` | 읽은 시각. `null`이면 안 읽음 |
| `createdAt` | 만든 시각 (`Asia/Seoul`, ISO-8601) |
| `aiFeature` | `targetType`이 `AI_JOB`일 때만: 그 작업의 AI 기능(`BRIEFING`·`EXPERIMENT`·`RETRO`·`SKILL_TAG`·`COVER_DRAFT`·`COVER_REVIEW`·`COVER_REWRITE`·`POSTING_HELPER`·`EXTRACT`·그 밖의 값). 다른 알림은 `null` |
| `snapshotId`, `jobRoleId`, `postingId`, `experienceId`, `experimentId` | `targetType`이 `AI_JOB`일 때만, 그 작업(`ai_job` 행)에 저장된 값. 없는 칸은 `null`. 다른 알림은 모두 `null`. 화면 이동용 id이고, 기능별로 채워지는 칸은 아래 "AI 알림 이동" 표를 본다 |

`type` 값(코드의 `NotificationType`과 같다): `TEAM_FEEDBACK`(내 경험에 피드백 도착) · `FEEDBACK_ADOPTED`(내 피드백 채택) · `TEAM_JOINED`(새 팀원 합류) · `TEAM_INVITED`(팀 초대, 12/23) · `POST_COMMENT`(내 글에 댓글) · `COMMENT_REPLIED`(내 댓글에 답글, `POST`·글 id. 원댓글 작성자가 글 작성자면 이것만 받는다) · `FOLLOWED`(새 팔로워) · `AI_JOB_SUCCEEDED` · `AI_JOB_FAILED` · `DEADLINE_D1`(마감 하루 전) · `MENTOR_ASSIGNED`(운영자가 멘토로 지정, `USER`·본인 id, 지정할 때마다) · `MENTOR_REVOKED`(운영자가 멘토 역할 해제, `USER`·본인 id, "멘토 역할이 해제되었어요.", 해제된 본인에게만, 해제할 때마다) · `MENTOR_APPLICATION_REJECTED`(멘토 신청 반려, `MENTOR_APPLICATION`·신청 id, 반려 사유가 있으면 문장 끝에 "사유: …"). 멘토 알림의 중복 방지 키에는 발행 시각이 들어가 해제 뒤 다시 지정해도 알림이 간다(WT-07, 이전에는 회원당 한 번).
`targetType` 값(코드의 `TargetType`과 같다): `EXPERIENCE` · `POST` · `AI_JOB` · `POSTING` · `USER` · `TEAM` · `SCHEDULE` · `MENTOR_APPLICATION`(마이페이지 멘토 신청 카드 `/me#mentor-apply`로 이동). 값 목록은 DB에 CHECK가 없고 서버 enum만 지킨다. 화면은 모르는 값이 와도 깨지지 않게 "이동 없음"으로 처리한다.

```json
GET /api/notifications?page=0&size=20&unreadOnly=false
200 {"content": [
      {"id": 42, "type": "POST_COMMENT", "targetType": "POST", "targetId": 7, "actorId": 12, "actorNickname": "김멘토",
       "message": "내 글에 새 댓글이 달렸어요.", "readAt": null, "createdAt": "2026-12-05T10:00:00",
       "aiFeature": null, "snapshotId": null, "jobRoleId": null, "postingId": null, "experienceId": null, "experimentId": null},
      {"id": 41, "type": "FOLLOWED", "targetType": "USER", "targetId": 15, "actorId": 15, "actorNickname": "탈퇴한 사용자",
       "message": "새 팔로워가 생겼어요.", "readAt": "2026-12-05T09:30:00", "createdAt": "2026-12-05T09:00:00",
       "aiFeature": null, "snapshotId": null, "jobRoleId": null, "postingId": null, "experienceId": null, "experimentId": null},
      {"id": 40, "type": "AI_JOB_SUCCEEDED", "targetType": "AI_JOB", "targetId": 31, "actorId": null, "actorNickname": null,
       "message": "회고 코칭 결과가 준비됐어요.", "readAt": null, "createdAt": "2026-12-05T08:00:00",
       "aiFeature": "RETRO", "snapshotId": 12, "jobRoleId": 1, "postingId": null, "experienceId": null, "experimentId": 9}],
     "page": 0, "size": 20, "totalElements": 3}

GET /api/notifications/unread-count
200 {"count": 2}

PATCH /api/notifications/42/read
200 {"id": 42, "type": "POST_COMMENT", "targetType": "POST", "targetId": 7, "actorId": 12, "actorNickname": "김멘토",
     "message": "내 글에 새 댓글이 달렸어요.", "readAt": "2026-12-05T10:05:00", "createdAt": "2026-12-05T10:00:00",
     "aiFeature": null, "snapshotId": null, "jobRoleId": null, "postingId": null, "experienceId": null, "experimentId": null}

PATCH /api/notifications/read-all
200 {"updatedCount": 1}

PATCH /api/notifications/999/read          (남의 알림이거나 없는 알림)
404 {"code": "NOTIFICATION_NOT_FOUND", "message": "알림을 찾을 수 없어요.", "fieldErrors": [], "requestId": "a1b2c3d4"}
```

(예시 값은 가짜다. `"탈퇴한 사용자"` 줄의 `actorId`는 남아 있지만 화면은 그 회원 프로필로 링크하지 않는다.)

#### 오류

| 상태 | 코드 | 언제 | 비고 |
|---|---|---|---|
| 400 | `INVALID_PAGE` | `page` < 0, `size`가 1~50 밖 | 기존 코드 |
| 400 | `BAD_REQUEST` | `page`·`size`·`unreadOnly`·`{id}`의 형식 오류 | 기존(Spring 기본 형식 오류, 구현 때 확인) |
| 401 | `UNAUTHORIZED` | 비로그인·세션 만료·탈퇴 | 기존. 스트림은 아래 메모 |
| 403 | `FORBIDDEN` | `PATCH`에 CSRF 헤더가 없거나 틀림 | 기존 |
| 404 | `NOTIFICATION_NOT_FOUND` | 남의 알림 id, 없는 id | 새 코드(구현됨). 문구는 "알림을 찾을 수 없어요." |

#### type → 이동 화면 (제안, 프론트가 만든다)

서버는 `targetType`·`targetId`만 준다. 아래 경로는 `frontend/src/router`의 현재 라우트로 확인한 값이다. 알림을 누르면 먼저 `PATCH …/read`로 읽음 처리하고 이동한다(제안).

| type | targetType (`targetId`) | 이동 | 상태 |
|---|---|---|---|
| `TEAM_FEEDBACK` | `EXPERIENCE` (경험 id) | `/experiences/:id` (S-08) | 라우트 있음 |
| `FEEDBACK_ADOPTED` | `EXPERIENCE` (경험 id) | `/experiences/:id` | 라우트 있음 |
| `TEAM_INVITED` | `TEAM` (팀 id) | `/notifications` (S-38, 알림 줄에서 수락·거절) | 라우트 있음 |
| `TEAM_JOINED` | `TEAM` (팀 id) | `/team` (S-30, 내 팀 하나라 id를 쓰지 않음) | 라우트 있음 |
| `POST_COMMENT` | `POST` (글 id) | `/community/:id` | 라우트 있음 |
| `COMMENT_REPLIED` | `POST` (글 id) | `/community/:id` | 라우트 있음 |
| `FOLLOWED` | `USER` (**팔로워의 회원 id**) | `/users/:id` (S-04) | 라우트 있음 |
| `AI_JOB_SUCCEEDED`·`AI_JOB_FAILED` | `AI_JOB` (작업 id) | `aiFeature`로 갈린다. 아래 "AI 알림 이동" 표 | 12/07 알림 응답에 `aiFeature`와 이동용 id를 더해 정했다 |
| `DEADLINE_D1` | `POSTING` (공고 id) | `/postings/:id` (S-20) | 라우트 있음. 일정에 공고가 연결된 경우 |
| `DEADLINE_D1` | `SCHEDULE` (일정 id) | `/schedules` (S-34) | 일정에 공고가 없는 경우(`posting_id`가 null). S-34는 JL20(2.18)으로 `/schedules` 라우트가 생겼다. 날짜로 바로 이동할지는 확인 필요 |

#### AI 알림 이동 (12/07 확정, WD-01)

`targetType`이 `AI_JOB`인 알림은 서버가 `ai_job`을 `targetId`로 조인해 어느 AI 기능인지(`aiFeature`)와 이동에 쓸 id를 함께 준다. 프론트가 `GET /api/ai-jobs/{id}`를 한 번 더 부르지 않아도 된다. 조인은 알림 받는 사람이 그 작업의 주인일 때만 하므로(`ai_job.owner_id = notification.user_id`) 남의 작업 id는 나오지 않는다. 작업 행이 지워졌으면 여섯 칸이 모두 `null`이다. 응답 칸은 목록·읽음 처리 응답·SSE `notification` 이벤트가 같다.

| `aiFeature` | 이동 | 쓰는 칸 | 화면 |
|---|---|---|---|
| `BRIEFING` | `/analysis` | (없음) | S-10 |
| `EXPERIMENT` | `/experiments/proposals` | (없음) | S-12 |
| `RETRO` | `/experiments/:experimentId/retro` | `experimentId`. `null`이면 `/experiments`(실험 목록) | S-15 |
| `SKILL_TAG` | `/experiences/:experienceId/edit` | `experienceId` | S-07. 추천 칩은 수정 화면에만 있고, 화면을 열면 `GET /api/experiences/{id}/skill-tags`로 정하지 않은 추천을 바로 보여 준다(12/07 임주형과 합의) |
| `COVER_DRAFT`·`COVER_REVIEW`·`COVER_REWRITE` | `/postings/:postingId/cover-letter` | `postingId` | S-35 |
| `POSTING_HELPER` | `/postings/:postingId` | `postingId` | S-20 |

- S-18(직무 상세)은 AI 알림의 이동 대상이 아니다. `jobRoleId`·`snapshotId`는 이동에는 쓰지 않고 알림 문구·분류용으로 함께 준다.
- **`RETRO` 작업 중 12/07 이전에 만든 행은 `experimentId`가 `null`**이다(`ai_job.experiment_id` 칸을 이때 추가했다). 이 알림은 실험 목록으로 이동한다. 마이그레이션은 `backend/migrations/2026-12-07-ai-job-experiment-id.sql`.
- **지워진 대상**: `experiment_id`·`experience_id`에는 FK가 없다. 실험을 지운 뒤에도 알림의 `experimentId`는 남아 있어, 그 화면의 조회가 404를 돌려주면 화면이 "찾을 수 없어요" 안내와 목록으로 가는 버튼을 보여 준다. 경험을 지우면 서버가 `SKILL_TAG` 작업의 `experienceId`를 `null`로 만든다(경험 삭제 때 처리, B1). 공고(`postingId`)는 `ai_job.posting_id`에 FK가 있다.
- 모르는 `aiFeature` 값(`EXTRACT` 등)이나 필요한 id가 `null`이면 화면은 "이동 없음"으로 처리한다(읽음 처리는 그대로).

#### 실시간(SSE)

헤더 벨은 서버가 알림 생성 즉시 밀어 주는 SSE(Server-Sent Events, 서버가 한 방향으로 이벤트를 흘려 보내는 HTTP 연결)로 받는다. 프론트는 브라우저 `EventSource`를 쓴다. 폴링이 아니라 SSE를 쓰는 이유는 결정 기록에 있다. 이 절의 숫자(25초·30분·5개)는 제안값 그대로 구현했고(`NotificationStream`의 상수 한 곳) 결정 대기 상태는 그대로다.

**응답 헤더**: `Content-Type: text/event-stream;charset=UTF-8`, `Cache-Control: no-cache`, `X-Accel-Buffering: no`(Nginx가 버퍼링하지 않게 하는 헤더).

**이벤트 3종**

| 이벤트 | 보내는 때 | data | `id` |
|---|---|---|---|
| `notification` | 내 알림이 새로 생겼을 때 | `NotificationItem` 한 건(위 JSON과 같은 모양) | 알림 `id` |
| `unread-count` | 연결 직후 한 번, 새 알림 뒤, 읽음 처리(`read`·`read-all`) 뒤 | `{"count": n}` | 없음 |
| (주석 줄) `: ping` | 25초마다 | 없음. 이벤트가 아니라 브라우저가 무시하는 주석이다 | 없음 |

- 연결 직후 `unread-count`를 한 번 보내 벨 숫자를 맞춘다(제안). 이 이벤트는 응답 헤더를 바로 내보내는 역할도 한다.
- 읽음 처리 뒤에도 `unread-count`를 같은 회원의 열린 연결 전부에 보낸다(제안). 탭이 여러 개일 때 한 탭에서 읽으면 다른 탭의 숫자도 바뀐다.
- `unread-count` 이벤트에는 `id`를 붙이지 않는다. SSE는 `id`가 없는 이벤트로 마지막 이벤트 id를 바꾸지 않으므로, `Last-Event-ID`는 항상 마지막 **알림** id다.
- `retry: 3000`(끊긴 뒤 재연결을 기다리는 시간 3초)을 첫 줄에 보낸다(제안).

```
GET /api/notifications/stream
Accept: text/event-stream
Cookie: JSESSIONID=...

HTTP/1.1 200
Content-Type: text/event-stream;charset=UTF-8
Cache-Control: no-cache
X-Accel-Buffering: no

retry: 3000

event: unread-count
data: {"count":2}

: ping

id: 42
event: notification
data: {"id":42,"type":"POST_COMMENT","targetType":"POST","targetId":7,"actorId":12,"actorNickname":"김멘토","message":"내 글에 새 댓글이 달렸어요.","readAt":null,"createdAt":"2026-12-05T10:00:00","aiFeature":null,"snapshotId":null,"jobRoleId":null,"postingId":null,"experienceId":null,"experimentId":null}

event: unread-count
data: {"count":3}

: ping
```

$1
- **실제 전송 모양**(구현 확인, MockMvc와 실제 톰캣 HTTP 테스트): Spring `SseEmitter`는 `retry:3000`(공백 없음), `data: {...}`(콜론 뒤 공백 한 칸), 주석은 `:ping`으로 쓴다. SSE 규칙상 콜론 뒤 공백은 있어도 없어도 같은 뜻이라 `EventSource`에는 차이가 없다. 위 예시의 공백은 읽기 쉽게 쓴 것이다. 응답 `Content-Type`은 `text/event-stream;charset=UTF-8`로 고정했다.

**끊긴 뒤 다시 연결 (결정 대기, 구현은 B안)**: 브라우저 `EventSource`는 연결이 끊기면 `retry` 시간 뒤 자동으로 다시 연결하면서, 마지막으로 받은 이벤트 `id`를 요청 헤더 `Last-Event-ID`에 실어 보낸다. 서버가 그 헤더로 놓친 알림을 다시 보낼지가 두 안의 차이다.

| 비교 | A안: `Last-Event-ID` 뒤의 알림을 다시 보냄 | B안: 연결 직후 `unread-count`만 보냄 |
|---|---|---|
| 동작 | 재연결 때 `id > Last-Event-ID`인 본인 알림을 DB에서 찾아 `notification` 이벤트로 재전송하고 `unread-count`를 보낸다. 한 번에 최대 50건(제안), 더 많으면 나머지는 목록 새로고침 | 재연결 때 `unread-count`만 보낸다. 알림 목록은 패널을 열 때 `GET /api/notifications`로 받는다 |
| 구현 복잡도 | 높다. 재전송 조회와 새 알림 전송이 겹칠 수 있어(연결 등록 → 조회 순서, `id` 중복 제거) 신경 써야 한다 | 낮다. 기존 `unread-count` 쿼리 하나 |
| 누락 처리 | 끊긴 동안 놓친 알림도 토스트로 보여 줄 수 있다. 50건 넘으면 일부는 목록으로 | 놓친 알림은 숫자와 목록에만 반영된다. 끊긴 동안의 실시간 토스트는 없다 |
| 서버 부하 | 재연결마다 알림 조회 1회 추가(`idx_notification_user_created`). 30분 타임아웃마다 모든 연결이 재연결하므로 주기적으로 몰릴 수 있다 | 재연결마다 `COUNT` 1회 |
| 다중 탭 | 탭마다 자기 `Last-Event-ID`로 따로 재전송해 같은 알림이 탭마다 토스트로 뜬다. 탭 사이 중복 제거는 프론트 몫 | 탭마다 숫자만 받으므로 상태가 어긋나지 않는다 |
| 테스트 난이도 | 높다. 끊김·재연결·상한 초과 경계, 동시 전송 경합 테스트가 필요하다 | 낮다 |

추천(확정 아님, 구현은 이 추천대로 B안): **B안으로 시작**하고 시간이 남으면 A안을 얹는다. 12/14 동결 전에 SSE 기본 흐름(연결·전송·heartbeat·타임아웃)을 먼저 안정시키는 편이 안전하고, B안은 A안으로 올려도 응답 형식이 바뀌지 않는다. **결정 대기**.

**인증**

- 세션 쿠키로 인증한다. `EventSource`는 요청 헤더를 직접 붙일 수 없는데 이 API는 헤더 대신 쿠키를 쓰므로 문제없다. 같은 출처(개발은 Vite `/api` 프록시, 운영은 Nginx)라 쿠키는 자동으로 간다. 다른 출처로 직접 부를 때만 `new EventSource(url, { withCredentials: true })`가 필요하다.
- `GET`이라 CSRF 대상이 아니다. 인증은 **연결을 맺을 때 한 번** 확인한다.
- 비로그인 연결은 401 `UNAUTHORIZED`(공통 오류 JSON, `Content-Type: application/json`)다. 주의: `EventSource`는 응답이 200이 아니거나 `text/event-stream`이 아니면 **재연결하지 않고 연결을 닫는다**(`readyState` = `CLOSED`). 그래서 프론트는 `onerror`에서 `CLOSED`이면 `GET /api/auth/me`나 `unread-count`로 세션을 확인해, 401이면 로그인으로 보내고 아니면 새 `EventSource`를 만든다(제안). 서버 쪽 주의: 요청의 `Accept`가 `text/event-stream`일 때 컨트롤러에서 난 오류(예: `GlobalExceptionHandler`의 JSON 오류 응답)가 406 같은 다른 상태로 바뀌지 않는지 구현 때 테스트로 확인했다. 실제로 바뀌었다: 공통 핸들러의 JSON 오류가 `HttpMediaTypeNotAcceptableException`으로 실패해 오류 응답을 쓰지 못했다. 그래서 `NotificationController`에 `ApiException` 전용 핸들러를 두고 `Content-Type: application/json`을 못 박았다([트러블슈팅](inji0212/troubleshooting/2026-12-05-WD-01-알림-API-SSE-구현-중-문제.md) 1). 보안 필터가 쓰는 401은 `Accept`와 무관하게 JSON이다(`SecurityConfig.authenticationEntryPoint`).
- 세션이 만료돼도 이미 열린 연결은 계속 열려 있다. 타임아웃(아래)으로 최대 30분 안에 서버가 연결을 끝내고, 재연결 때 401이 나온다(제안). 로그아웃(`POST /api/auth/logout`)·탈퇴(`DELETE /api/users/me`, 커밋 뒤)하면 서버가 그 회원의 열린 연결을 모두 `event: bye`(`{"reason":"LOGGED_OUT"}` 또는 `{"reason":"WITHDRAWN"}`)를 보내고 닫는다. 같은 회원이 다른 브라우저에서 연 연결도 함께 닫힌다(연결을 세션별로 구분하지 않는다). 프론트는 `bye`를 받으면 재연결하지 않는다.
$1 확인 결과: 실제 톰캣(`NotificationStreamHttpTest`)에서 서버가 연결을 끝낼 때 "응답이 이미 커밋됨" 오류가 나지 않았고 MockMvc `asyncDispatch`(`NotificationStreamApiTest`)도 통과해, `SecurityConfig`에 `dispatcherTypeMatchers`는 넣지 않았다. 운영에서 그 오류 로그가 보이면 그때 넣는다.$2
**연결 수·타임아웃·heartbeat (제안, 결정 대기)**

| 항목 | 제안 | 이유 |
|---|---|---|
| 사용자당 연결 | 여러 개 허용(탭마다 하나), 상한 5개 | 탭을 여러 개 열 수 있다. 상한 없이 두면 연결이 쌓인다 |
| 상한 초과 | 가장 오래된 연결에 `event: bye`(`{"reason":"TOO_MANY_CONNECTIONS"}`)를 보내고 닫는다 | 닫기만 하면 그 탭이 곧바로 자동 재연결해 다른 탭을 다시 밀어내는 반복이 생길 수 있다. 프론트는 `bye`를 받으면 `close()`하고 탭이 다시 보일 때(`visibilitychange`) 다시 연결한다(확인 필요) |
| 타임아웃 | 연결 30분 뒤 서버가 `complete` | 쓰지 않는 연결을 정리하고 세션 확인을 주기적으로 받는다. 브라우저가 자동 재연결한다 |
| heartbeat | 25초마다 `: ping` | Nginx·프록시의 유휴 연결 기본 제한 60초보다 짧게 |

브라우저는 HTTP/1.1에서 한 출처에 동시 연결을 6개까지만 연다. SSE 하나가 탭마다 그 한 칸을 계속 차지하므로 탭이 많으면 일반 API 요청이 대기할 수 있다. 운영에서 HTTP/2를 쓰면 이 제한이 크게 늘어난다(확인 필요: 운영 Nginx의 HTTP/2 사용 여부). 탭 하나만 연결을 맺고 나머지에 나눠 주는 방식(`BroadcastChannel` 등)은 프론트 몫이고 이번 범위 밖이다.

**운영 설정 필요 (저장소에 Nginx 설정·배포 문서가 없다)**: Nginx를 앞에 두면 아래가 없을 때 이벤트가 모였다가 한꺼번에 오거나 연결이 끊긴다. 앱 서버만 직접 열면 필요 없다. 코드 저장소 밖(배포 서버) 설정이라 구현 PR과 별도로 챙긴다.

| 설정 | 값 | 이유 |
|---|---|---|
| `proxy_buffering` | `off` (`/api/notifications/stream` 위치만) | 이벤트를 버퍼에 모으지 않고 바로 내려보낸다 |
| `proxy_http_version` + `proxy_set_header Connection ''` | `1.1` + 빈 값 | 업스트림 연결을 유지(keep-alive)한다 |
| `proxy_read_timeout` | 타임아웃(30분)보다 길게, 예 `3600s` | 기본 60초면 heartbeat 사이에 끊길 수 있다. heartbeat가 있어도 서버 정상 종료보다 먼저 끊기지 않게 한다 |
| 응답 헤더 `X-Accel-Buffering: no` | 앱이 보냄 | 위 설정이 빠져도 Nginx 버퍼링을 끈다 |
| `Cache-Control: no-cache` | 앱이 보냄 | 중간 장치가 응답을 저장하지 않게 한다 |
| 압축(gzip) | 이 경로는 끔 | 압축 버퍼가 이벤트를 붙잡는다 |

**한 서버 가정**: 열린 연결 목록을 서버 메모리에 둔다(사용자 id → 연결 목록). 서버를 여러 대로 늘리면 다른 서버에 붙은 연결에 알림이 가지 않으므로 그때는 별도 전달 장치(Redis pub/sub 등)가 필요하다. 지금은 한 대라고 가정한다(확인 필요).

- 변경 기록: [알림 기반](inji0212/changes/2026-12-04-WD-01-알림-기반.md), 결정 기록: [알림 API·SSE](inji0212/decisions/2026-12-05-WD-01-알림-API-SSE.md)

### 2.16 GitHub 근거 링크 = JL16a (유예린)

경험 기록에 GitHub 저장소·PR 링크를 붙여 근거로 보여 준다. **링크만** 다룬다. GitHub 계정 연결(OAuth)·해제와 S-33은 이 절이 아니라 [2.19](#219-github-계정-연결--jl16b-유예린)에 있다(토큰 저장 없음, 권한 범위 없음). 모두 회원 전용이고 변경 요청은 CSRF가 필요하다. 설계는 [JL15·JL16 설계](ares-0410/decisions/2026-12-04-JL15-JL16-설계.md) 3절, 변경 기록은 [JL16a GitHub 링크](ares-0410/changes/2026-12-04-JL16a-GitHub-링크.md)다.

| 메서드 | 경로 | 요청 | 응답 |
|---|---|---|---|
| GET | `/api/experiences/{id}/github-links` | - | 200 `{items:[{id, kind, owner, repo, number, url}]}`, 붙인 순서. `kind`는 `REPO`·`PR`, `number`는 `PR`일 때만 값이 있고 아니면 `null`. 남의 경험·없는 경험은 404 `EXPERIENCE_NOT_FOUND` |
| POST | `/api/experiences/{id}/github-links` | `url` | 201 링크 한 건(위 `items`의 한 칸과 같은 모양). 400 `INVALID_GITHUB_URL`(규칙 밖 주소. 숫자 같은 값은 문자열로 읽혀 여기에 해당)·`VALIDATION_FAILED`(`url`이 없음·null·빈 문자열), 400 `BAD_REQUEST`(`url`이 객체 같은 읽을 수 없는 모양), 404 `EXPERIENCE_NOT_FOUND`(남의 경험 포함), 409 `ALREADY_LINKED`·`LINK_LIMIT`, 401 `UNAUTHORIZED`(탈퇴 처리가 끝난 회원) |
| GET | `/api/github-links` | - | 200 `{items:[{id, kind, owner, repo, number, url, experienceId, experienceTitle}]}`, 내 모든 경험의 링크를 최근 순으로(12/23) |
| DELETE | `/api/github-links/{id}` | - | 204. 남의 링크·없는 링크는 404 `GITHUB_LINK_NOT_FOUND`. 한 번 뗀 링크를 다시 떼면 404 |

```json
POST /api/experiences/12/github-links   {"url": "https://github.com/octocat/hello-world/pull/42/"}
201 {"id": 5, "kind": "PR", "owner": "octocat", "repo": "hello-world", "number": 42, "url": "https://github.com/octocat/hello-world/pull/42"}

GET /api/experiences/12/github-links
200 {"items": [{"id": 5, "kind": "PR", "owner": "octocat", "repo": "hello-world", "number": 42, "url": "https://github.com/octocat/hello-world/pull/42"}]}
```

(예시 값은 가짜다.)

- **주소 규칙**: 서버는 주소를 열지 않는다(요청 보내기 없음, SSRF 없음). 문자열만 검사한다. `https://github.com/{owner}/{repo}` 또는 `https://github.com/{owner}/{repo}/pull/{번호}`만 받는다. owner는 영문·숫자·`-` 1~39자, repo는 영문·숫자·`.`·`_`·`-` 1~100자, PR 번호는 0으로 시작하지 않는 9자리까지, 전체 300자 이하(앞뒤 공백을 지운 뒤 센다). `http`·다른 호스트(`github.com.evil.example`)·사용자 정보(`user@`)·포트·그 밖의 경로(`/issues/1`, `/tree/main`)·잘못된 `%` 인코딩은 400 `INVALID_GITHUB_URL`이다.
- **정규화**: 앞뒤 공백, 끝의 `/`, 저장소 주소 끝의 `.git`, 쿼리(`?`)와 조각(`#`)을 지우고 스킴·호스트는 소문자로 맞춘 주소를 저장하고 응답한다. owner·repo의 대소문자는 입력 그대로 둔다. 응답의 `url`이 저장된 값이다.
- **중복·한도**: 같은 경험에 정규화한 주소가 같으면(대소문자 무시) 409 `ALREADY_LINKED`, 경험 하나에 10개가 차 있으면 409 `LINK_LIMIT`. 둘 다 해당하면 `ALREADY_LINKED`가 먼저다. 저장소와 그 저장소의 PR은 서로 다른 링크다. 한도는 경험마다 따로 센다.
- **`kind`**: 요청에서 받지 않는다. 서버가 주소 모양으로 정한다(저장소 `REPO`, PR `PR`). DB에 값 목록 CHECK가 없으므로 이 두 값만 만드는 것이 서버 검사다.
- **소유**: 남의 경험·남의 링크는 없는 것과 같은 404다(존재를 숨긴다). 소유자(owner)가 내 GitHub 계정인지는 보지 않는다. 계정 연결(2.19)이 생겼지만 이 응답은 바꾸지 않았다. 설계의 `mine` 필드는 필요하면 후속으로 더하며 지금은 응답에 없다.
- **동시성**: 붙이기·떼기는 `users` 행 `FOR UPDATE`로 잠그고 ACTIVE를 다시 확인한 뒤(탈퇴와 겹치면 401) 경험 행(붙이기) 또는 링크 행(떼기)을 잠근다. 경험 삭제·탈퇴도 `users`를 먼저 잠그므로 거꾸로 잡는 곳이 없다. 같은 경험에 동시에 열두 번 붙여도 10개까지, 같은 주소를 동시에 붙이면 한 번만 붙는다. 삭제가 끝난 뒤에는 링크가 되살아나지 않는다(붙이기는 경험 삭제 뒤 404, 탈퇴 뒤 401).
- **삭제 연쇄**: 경험을 지우면 그 경험의 링크가 지워지고, 탈퇴하면 내 링크가 모두 지워진다(이인지의 삭제 순서). 링크를 붙이거나 떼도 경험의 `revision`은 오르지 않으므로 분석이 오래됨(STALE)으로 바뀌지 않는다.
- **쓰이는 곳**: S-08 "GitHub 근거" 카드에 표시만 한다. 분석 점수·근거·AI 브리핑·공유(S-32) 응답에는 쓰이지 않는다(결정 5번). 기존 경험 응답(`GET /api/experiences/{id}`)은 바꾸지 않았다.
- **오류 코드(새로 생김, 화면 문구는 `githubLinkRules.js`의 `GITHUB_LINK_ERROR_MESSAGES`, mock은 `mock/githubLinkStore.js`)**: `INVALID_GITHUB_URL`(400), `GITHUB_LINK_NOT_FOUND`(404), `ALREADY_LINKED`·`LINK_LIMIT`(409). `EXPERIENCE_NOT_FOUND`·`VALIDATION_FAILED`·`UNAUTHORIZED`는 기존 코드다.

### 2.17 지원 상태 = JL19 (유예린)

공고마다 내 지원 상태(PLANNED·APPLIED·INTERVIEW·OFFER·REJECTED)와 메모를 한 건씩 저장하고, 내 지원 현황을 상태별로 본다. 모두 회원 전용이고 PUT·DELETE는 CSRF가 필요하다. 한 사람이 한 공고에 한 건(`UNIQUE(user_id, posting_id)`)이라 경로가 곧 키다. 변경 기록은 [JL19 지원 상태](ares-0410/changes/2026-12-05-JL19-지원-상태.md), 테이블은 [WD-03](ares-0410/changes/2026-12-05-application-user-schedule-테이블.md)다.

| 메서드 | 경로 | 요청 | 응답 |
|---|---|---|---|
| GET | `/api/postings/{postingId}/application` | - | 200 `ApplicationItem`(아래). 남긴 적 없으면 404 `APPLICATION_NOT_FOUND`, 없는 공고는 404 `POSTING_NOT_FOUND` |
| PUT | `/api/postings/{postingId}/application` | `status`(필수), `memo`(선택, 500자), `appliedAt`(선택, `yyyy-MM-dd`) | 처음이면 201 + `Location`, 있으면 200. 둘 다 `ApplicationItem`. 400 `INVALID_STATUS`·`INVALID_APPLIED_AT`·`VALIDATION_FAILED`(메모 501자↑, `fieldErrors`에 `memo`), 404 `POSTING_NOT_FOUND` |
| DELETE | `/api/postings/{postingId}/application` | - | 204 (이미 없어도, 없는 공고여도 204) |
| GET | `/api/applications` | `status`(선택), `page`(기본 0), `size`(기본 20, 1~50), `includeLive`(선택, 기본 `false`) | 200 페이지 `{content:[ApplicationItem], page, size, totalElements}`, 수정이 최근인 순서. `includeLive=true`면 실시간 공공기관 공고의 지원 상태도 함께(12/22 WT-07). 400 `INVALID_PAGE`(쪽 오류가 먼저)·`INVALID_STATUS` |
| GET | `/api/postings/live/{id}/application` | - | 200 `ApplicationItem`(`postingId`는 `null`, `livePostingId`가 붙는다). 남긴 적 없으면 404 `APPLICATION_NOT_FOUND`. 비로그인 401 (12/22 WT-07) |
| PUT | `/api/postings/live/{id}/application` | 등록 공고와 같은 본문 | 처음이면 201 + `Location`, 있으면 200. 400은 등록 공고와 같고, 처음 남길 때 복사할 공고가 없으면 404 `LIVE_POSTING_NOT_FOUND`(받은 목록이 없으면 503 `LIVE_POSTINGS_UNAVAILABLE`) (12/22 WT-07) |
| DELETE | `/api/postings/live/{id}/application` | - | 204 (이미 없어도 204) (12/22 WT-07) |

```json
PUT /api/postings/12/application   {"status": "APPLIED", "memo": "서류 제출함", "appliedAt": "2026-12-05"}
201 {"id": 3, "postingId": 12, "title": "백엔드 신입", "company": "회사 A", "expiresAt": "2026-12-20", "expired": false,
     "status": "APPLIED", "memo": "서류 제출함", "appliedAt": "2026-12-05", "updatedAt": "2026-12-05T10:24:00"}

GET /api/applications?status=APPLIED&page=0&size=20
200 {"content": [{"id": 3, "postingId": 12, "title": "백엔드 신입", "company": "회사 A", "expiresAt": "2026-12-20", "expired": false,
      "status": "APPLIED", "memo": "서류 제출함", "appliedAt": "2026-12-05", "updatedAt": "2026-12-05T10:24:00"}],
     "page": 0, "size": 20, "totalElements": 1}
```

(예시 값은 가짜다.)

- **실시간 공공기관 공고**(12/22 WT-07, [변경 기록](ares-0410/changes/2026-12-22-WT-07-실시간-공고-지원-현황.md)): 값 검사·201/200/204·잠금·소유 규칙은 등록 공고와 같고 `live_application` 표에 저장한다. 처음 남길 때 서버가 받아 둔 목록(빠졌으면 내 관심 공고 사본)의 제목·기관·마감일·상세를 복사하며 화면이 보낸 값은 쓰지 않는다. 그 뒤 읽기·바꾸기·지우기는 외부 목록을 보지 않는다. 응답의 `title`·`company`·`expiresAt`은 이 복사본 값이다. 목록에서 빠진 공고의 상세는 관심 공고 사본이 없어도 지원 상태 사본으로 `fromSavedCopy: true`를 준다.
- **목록 호환**: `includeLive`를 보내지 않으면 응답은 전과 같다(등록 공고만, `livePostingId` 키 없음). `includeLive=true`면 실시간 항목은 `postingId: null`과 `livePostingId`를 가지며, 두 표를 SQL에서 합쳐 상태로 거르고 수정 최신순(같으면 실시간 먼저, id 큰 순)으로 쪽을 나눈다. `totalElements`는 둘의 합이다. 기본값을 끈 까닭은 `postingId`가 늘 있다고 보는 옛 화면이 깨지지 않게 하려는 것이다.
- **통째로 바꾼다**: PUT은 보낸 값으로 행 전체를 바꾼다. 안 보낸 `memo`·`appliedAt`은 비운다. 서버가 `appliedAt`을 대신 채우지 않는다.
- **값 검사**: `status`는 다섯 값만(대문자 그대로, 없거나 빈 값·소문자·공백 포함은 400 `INVALID_STATUS`). `appliedAt`은 `yyyy-MM-dd` 날짜만 받고 2000-01-01~2100-12-31 밖이거나 없는 날짜이거나 `PLANNED`와 함께면 400 `INVALID_APPLIED_AT`. 메모는 앞뒤 공백을 지우고 비면 `null`. 값 목록에 DB CHECK가 없어 서버가 검사한다. 검사 순서는 메모 길이(본문 검사) → 상태 → 지원일 → 공고 존재다.
- **응답의 공고 요약**: `title`·`company`·`expiresAt`은 스크랩과 달리 저장 때의 복사본이 아니라 지금 공고 값이다. `expired`는 `expiresAt`이 서울 기준 오늘보다 이전이면 `true`(마감일이 없으면 `false`)로 스크랩·홈과 같다. `appliedAt`은 날짜만이고 없으면 `null`.
- **소유**: 경로에 id가 없고 항상 로그인한 사람의 행만 읽고 쓴다. 남의 지원 상태는 "남긴 적 없음"과 구분되지 않는다. `job_posting`에는 숨김 칸이 없어 없는 공고(지워진 공고 포함)만 404 `POSTING_NOT_FOUND`다.
- **동시성**: PUT·DELETE는 `users` 행 `FOR UPDATE`로 잠그고 ACTIVE를 다시 확인한 뒤(탈퇴와 겹치면 401) `application` 행을 잠근다. 같은 사람이 같은 공고에 동시에 저장해도 UNIQUE 충돌(500) 없이 한 줄만 남는다(`201` 한 번, 나머지 `200`). 탈퇴·팔로우·공유와 같은 순서다.
- **공고 삭제와의 관계**: 공고 FK에 ON DELETE가 없어 지원 상태가 걸린 공고는 운영자가 지울 수 없다(409 `POSTING_IN_USE`). PUT이 공고를 확인한 직후 지워지면 500이 아니라 404 `POSTING_NOT_FOUND`다.
- **쓰이는 곳**: S-20 "내 공고 관리", 실시간 공고 상세의 "지원 현황"(12/22), S-21 "지원 현황" 탭에 표시만 한다. 분석 점수·AI 브리핑·공유 응답에는 쓰이지 않는다. 홈 `savedPostings`는 같은 공고의 상태·메모를 표시만 한다(`HomeMapper.xml`의 LEFT JOIN. 읽을 수 있는 다른 코드는 `ApplicationIsolationTest`의 허용 목록에 있다).
- **삭제 연쇄**: 탈퇴하면 이 행도 지워진다(`WithdrawalService`의 `DELETE FROM application WHERE user_id=?`, PR 리뷰 지적으로 같은 PR에서 더했다). `live_application`도 함께 지운다(12/22).
- **오류 코드**: 새로 생긴 것은 `INVALID_APPLIED_AT`(400)·`APPLICATION_NOT_FOUND`(404). `INVALID_STATUS`·`INVALID_PAGE`·`VALIDATION_FAILED`·`POSTING_NOT_FOUND`·`UNAUTHORIZED`는 기존 코드다. 화면 문구는 `applicationRules.js`의 `APPLICATION_ERROR_MESSAGES`, mock은 `mock/applicationStore.js`.

### 2.17a 저장한 자소서 = WT-07 (이인지, 12/23)

공고마다 내가 쓴 자소서를 한 건 저장하고 모아 본다. 모두 회원 전용이고 PUT·DELETE는 CSRF가 필요하다. AI 초안·첨삭 요청은 그대로 `/api/ai-jobs`(C1·C2)다. 변경 기록은 [자소서 목록과 저장](inji0212/changes/2026-12-23-자소서-목록과-저장.md)이다.

| 메서드 | 경로 | 요청 | 응답 |
|---|---|---|---|
| GET | `/api/cover-letters` | - | 200 `[{postingId, title, company, expiresAt, expired, status, questionCount, writtenCount, aiJobId, aiFeature, updatedAt}]`, 최근 순(쪽 없음). `status`는 `WRITING`·`FINISHED`·`AI_ONLY` |
| GET | `/api/cover-letters/{postingId}` | - | 200 `{postingId, questions, excludedExperienceIds, finished, version, updatedAt}`. 없으면 404 `COVER_LETTER_NOT_FOUND` |
| PUT | `/api/cover-letters/{postingId}` | `questions` `[{question, limit, text}]` 1~3개, `excludedExperienceIds`, `finished`, `baseVersion`(읽었던 `version`, 처음이면 0) | 200 저장한 값. 400 `COVER_LETTER_INVALID`(문항 500자·글 5000자·제한 100~2000자·개수)·`COVER_LETTER_EMPTY`, 404 `POSTING_NOT_FOUND`, 409 `COVER_LETTER_CONFLICT` |
| DELETE | `/api/cover-letters/{postingId}` | - | 204 (이미 없어도 204) |

- **먼저 저장한 글 보호**: `version`은 처음 저장한 시각(밀리초)에서 시작해 저장할 때마다 1 오른다. 지우고 다시 만든 글도 옛 번호와 겹치지 않는다. `baseVersion`이 지금 `version`과 다르면 409로 막고, 화면이 덮어쓸지 묻는다.
- **AI_ONLY**: 저장한 글이 없고 성공한 초안·첨삭·다시 쓰기 작업만 있는 공고다. `aiJobId`로 그 결과를 연다. 저장한 글이 있는 공고는 저장한 글 한 줄만 나온다.
- **삭제**: 저장한 글만 지운다. AI 작업 기록은 남아 `AI_ONLY` 줄로 다시 보일 수 있다. 탈퇴하면 함께 지운다.

### 2.18 내 일정 = JL20 (유예린)

공고 마감·면접 같은 내 일정을 등록·수정·삭제하고 날짜 범위로 본다. 모두 회원 전용이고 POST·PATCH·DELETE는 CSRF가 필요하다. 변경 기록은 [JL20 내 일정](ares-0410/changes/2026-12-05-JL20-내-일정.md), 테이블은 [WD-03](ares-0410/changes/2026-12-05-application-user-schedule-테이블.md)다.

| 메서드 | 경로 | 요청 | 응답 |
|---|---|---|---|
| GET | `/api/schedules` | `from`·`to`(둘 다 필수, `yyyy-MM-dd`, 둘 다 포함) | 200 `{items:[ScheduleItem]}`. 400 `INVALID_DATE_RANGE`(없음·날짜가 아님·`from`이 `to`보다 늦음·366일 초과·2000-01-01~2100-12-31 밖) |
| POST | `/api/schedules` | `type`·`title`·`scheduleDate`(필수), `scheduleTime`·`memo`·`postingId`·`livePostingId`(선택, 12/22) | 201 `ScheduleItem`(`Location` 없음). 400 `INVALID_SCHEDULE_TYPE`·`INVALID_SCHEDULE_DATE`·`INVALID_SCHEDULE_TIME`·`VALIDATION_FAILED`(제목 없음·100자 초과, 메모 501자↑, 공고 번호 0 이하, `fieldErrors`에 칸 이름), 404 `POSTING_NOT_FOUND`, 409 `SCHEDULE_LIMIT` |
| PATCH | `/api/schedules/{id}` | 만들기와 같은 본문 | 200 `ScheduleItem`. 400은 만들기와 같고, 404 `SCHEDULE_NOT_FOUND`(남의 일정·없는 일정)·`POSTING_NOT_FOUND` |
| DELETE | `/api/schedules/{id}` | - | 204. 남의 일정·없는 일정·이미 지운 일정은 404 `SCHEDULE_NOT_FOUND` |

```json
POST /api/schedules   {"type": "INTERVIEW", "title": "1차 면접", "scheduleDate": "2026-12-10", "scheduleTime": "14:30",
                       "memo": "화상 면접", "postingId": 12}
201 {"id": 7, "type": "INTERVIEW", "title": "1차 면접", "scheduleDate": "2026-12-10", "scheduleTime": "14:30",
     "memo": "화상 면접", "postingId": 12, "postingTitle": "백엔드 신입", "company": "가나다소프트"}

GET /api/schedules?from=2026-12-01&to=2026-12-31
200 {"items": [{"id": 7, "type": "INTERVIEW", "title": "1차 면접", "scheduleDate": "2026-12-10", "scheduleTime": "14:30",
      "memo": "화상 면접", "postingId": 12, "postingTitle": "백엔드 신입", "company": "가나다소프트"}]}
```

(예시 값은 가짜다.)

- **값 검사**: `type`은 `DEADLINE`·`INTERVIEW`·`ETC`만(대문자 그대로, 소문자·빈 값은 400 `INVALID_SCHEDULE_TYPE`). `scheduleDate`는 필수이고 `yyyy-MM-dd` 날짜만 받으며 2000-01-01~2100-12-31 밖·없는 날짜는 400 `INVALID_SCHEDULE_DATE`. `scheduleTime`은 선택(없거나 빈 값이면 시각 미정)이고 `HH:mm`(00:00~23:59)만 받으며 초(`09:30:00`)·한 자리 시(`9:30`)·`24:00`은 400 `INVALID_SCHEDULE_TIME`. 제목은 앞뒤 공백을 지운 뒤 1~100자, 메모는 500자까지이고 공백뿐이면 `null`이다. 값 목록에 DB CHECK가 없어 서버가 검사한다. 검사 순서는 제목·메모·공고 번호(본문 검사, `VALIDATION_FAILED`) → 종류 → 날짜 → 시각 → (잠금 뒤) 공고 존재 → 개수 한도다.
- **통째로 바꾼다**: PATCH는 보낸 값으로 행 전체를 바꾼다. 안 보낸 `scheduleTime`·`memo`·`postingId`는 비운다(스크랩·게시글 PATCH와 같은 방식).
- **응답 모양**: 키 아홉 개(`id`, `type`, `title`, `scheduleDate`, `scheduleTime`, `memo`, `postingId`, `postingTitle`, `company`). 시각·메모·공고가 없으면 `null`이다. `postingTitle`·`company`는 연결한 등록 공고의 **지금** 제목과 회사다(공고 `FK`로 조인, 연결이 없으면 `null`. `company`는 12/23 WT-07에 추가). 실시간 공공기관 공고를 저장해 생긴 일정과 그 공고에서 넣은 일정에만 `livePostingId`가 더 붙고(그 밖의 일정에는 키가 없다), 화면은 `/postings/live/{livePostingId}`로 잇는다. PATCH해도 남는다(12/22 WT-07).
- **목록**: `from`~`to`(둘 다 포함)의 내 일정만, 날짜 → 시각(시각 미정이 그날의 맨 앞) → `id` 순이다. 범위는 366일(윤년 한 해)까지라 한 번에 한 해를 넘게 볼 수 없다. 화면은 한 달씩 부른다.
- **개수 한도**: 한 사람이 가질 수 있는 일정은 500개다. 500개가 차 있으면 만들기가 409 `SCHEDULE_LIMIT`이고 지우면 다시 만들 수 있다. 사람마다 따로 센다.
- **소유**: 경로의 `id`가 남의 것이어도 없는 번호와 같은 404 `SCHEDULE_NOT_FOUND`다(존재를 숨긴다). 목록은 항상 로그인한 사람의 행만 읽는다. 일정 404가 공고 404보다 먼저다.
- **공고 연결**: `postingId`는 선택이고 있으면 존재하는 공고여야 한다(없으면 404 `POSTING_NOT_FOUND`, 번호가 0 이하면 400). 공고 FK에 ON DELETE가 없어 일정이 걸린 공고는 운영자가 지울 수 없다(409 `POSTING_IN_USE`, WD-03). 만들기·바꾸기가 공고를 확인한 직후 지워지면 500이 아니라 404 `POSTING_NOT_FOUND`다.
- **실시간 공고 연결**(12/22 WT-07): POST에만 `livePostingId`를 보낼 수 있다(지원 현황의 "면접 일정 추가"). 내 관심 공고나 내 지원 상태에 있는 번호여야 하고 아니면 404 `POSTING_NOT_FOUND`, `postingId`와 함께 보내면 400 `VALIDATION_FAILED`, 0 이하도 400이다. PATCH는 보낸 `livePostingId`를 읽지 않고 기존 연결을 둔다. 지원 상태를 지워도 일정은 남는다. 관심 공고의 자동 마감 일정 처리는 `source='SCRAP'`만 다뤄 이 일정을 지우거나 덮어쓰지 않는다.
- **동시성**: 만들기·바꾸기·지우기는 `users` 행 `FOR UPDATE`로 잠그고 ACTIVE를 다시 확인한 뒤(탈퇴와 겹치면 401) `user_schedule`을 읽고 쓴다(바꾸기는 내 행도 잠근다). 같은 사람이 한도 바로 아래에서 동시에 만들어도 500개를 넘지 않는다. 탈퇴·팔로우·지원 상태와 같은 순서다.
- **삭제 연쇄**: 탈퇴하면 내 일정이 모두 지워진다(`WithdrawalService`, `DELETE FROM user_schedule WHERE user_id=?`). 일정을 지워도 공고·지원 상태에는 영향이 없다.
- **쓰이는 곳**: S-34 "내 일정"에만 표시한다. 분석 점수·AI 브리핑·공유·홈 응답에는 쓰이지 않는다(`ScheduleIsolationTest`가 코드가 `user_schedule`을 읽지 않음을 허용 목록으로 지킨다). 마감 D-1 알림(이인지)이 이 날짜를 읽게 되면 그 코드를 허용 목록에 더한다.
- **오류 코드**: 새로 생긴 것은 `INVALID_SCHEDULE_TYPE`·`INVALID_SCHEDULE_DATE`·`INVALID_SCHEDULE_TIME`·`INVALID_DATE_RANGE`(400), `SCHEDULE_NOT_FOUND`(404), `SCHEDULE_LIMIT`(409). `VALIDATION_FAILED`·`POSTING_NOT_FOUND`·`UNAUTHORIZED`는 기존 코드다. 화면 문구는 `scheduleRules.js`의 `SCHEDULE_ERROR_MESSAGES`, mock은 `mock/scheduleStore.js`.

### 2.19 GitHub 계정 연결 = JL16b (유예린)

내 GitHub 계정(숫자 id·로그인 이름)을 서비스에 연결·해제한다. **토큰은 저장하지 않고** 권한 범위(scope)는 비운다. GitHub는 로그인 수단이 아니라 이미 로그인한 회원에게 계정을 붙이는 용도다. 모두 회원 전용이고 POST·DELETE는 CSRF가 필요하다. 콜백은 GET이라 CSRF 대신 세션의 `state`가 막는다. 설계는 [JL15·JL16 설계](ares-0410/decisions/2026-12-04-JL15-JL16-설계.md) 3.4절, 변경 기록은 [JL16b GitHub 연결](ares-0410/changes/2026-12-05-JL16b-GitHub-연결.md)이다.

| 메서드 | 경로 | 요청 | 응답 |
|---|---|---|---|
| GET | `/api/github/connection` | - | 200 `{configured, connected}`. 연결돼 있으면 `login`·`connectedAt`(`yyyy-MM-ddTHH:mm:ss`, 서울 시각)이 더해지고 아니면 두 키가 없다. 키가 비어 있어도 오류가 아니라 `configured:false`다 |
| POST | `/api/github/connection/start` | - | 200 `{authorizeUrl}`(`Cache-Control: no-store`). 503 `GITHUB_NOT_CONFIGURED`(키가 비어 있음), 409 `GITHUB_ALREADY_CONNECTED`, 401 `UNAUTHORIZED`(탈퇴 처리가 끝난 회원 포함) |
| GET | `/api/github/callback` | `code`, `state`, `error`(GitHub가 부름. 모두 선택) | **JSON이 아니라** 302 + 상대 경로 `Location: /github?result=connected`·`result=denied`·`result=error&reason=STATE_MISMATCH`·`EXCHANGE_FAILED`·`ACCOUNT_IN_USE`·`ALREADY_CONNECTED`. 로그인하지 않았으면(또는 탈퇴 처리가 끝났으면) 401 |
| DELETE | `/api/github/connection` | - | 204. 연결이 없어도 204. 붙여 둔 GitHub 링크(`evidence_link`)는 남는다 |

```json
POST /api/github/connection/start
200 {"authorizeUrl": "https://github.com/login/oauth/authorize?client_id=...&redirect_uri=http%3A%2F%2Flocalhost%3A5173%2Fapi%2Fgithub%2Fcallback&state=..."}

GET /api/github/callback?code=...&state=...
302 Location: /github?result=connected

GET /api/github/connection
200 {"configured": true, "connected": true, "login": "octocat", "connectedAt": "2026-12-05T12:33:10"}
200 {"configured": true, "connected": false}
```

(예시 값은 가짜다. `...`는 값을 줄여 적은 것이다.)

- **흐름**: `start`가 무작위 `state`(32바이트, 256비트)를 세션에 `{값, 만든 시각}`으로 두고 승인 주소를 준다. 주소에 `scope`는 없고 `redirect_uri`는 서버 설정값이다(요청에서 받지 않는다). 화면이 그 주소로 이동하면 회원이 GitHub에서 승인하고, GitHub가 `callback`으로 브라우저를 되돌린다. 서버가 `state`를 확인하고 코드를 토큰으로 교환해(서버끼리) `GET /user`로 계정 id·이름만 읽은 뒤 토큰을 버리고 `oauth_account`에 저장한다.
- **`state`**: 10분 안에, 한 번만 쓴다. 세션에 시작한 회원 번호도 함께 두고, 콜백이 온 회원이 다르면(같은 세션에서 다른 회원으로 다시 로그인한 경우) 맞지 않은 것으로 본다. 콜백이 오면 맞든 틀리든 세션에서 먼저 지운다. 없음·다름·만료·이미 씀·다른 회원이 시작한 것은 모두 `reason=STATE_MISMATCH`이고 이때 GitHub를 부르지 않는다. 새로 `start`하면 앞의 것을 덮어쓴다.
- **거절**: `state`가 맞고 `error=access_denied`이면 `result=denied`. 다른 `error`·코드 없음·교환 실패·계정 정보 이상은 `reason=EXCHANGE_FAILED`.
- **저장하는 것**: GitHub 숫자 id(`provider_user_id`)·로그인 이름·연결 시각뿐이다. 토큰·코드·클라이언트 비밀은 로그·DB·예외 메시지·응답 어디에도 두지 않는다. 한 GitHub 계정은 한 회원에게만 붙는다(`UNIQUE(provider, provider_user_id)`).
- **이미 연결돼 있을 때**: `start`는 409. 승인이 겹쳐 콜백이 오면 같은 GitHub 계정이면 `connected`(그대로), 다른 계정이면 `reason=ALREADY_CONNECTED`다. 바꿔치기는 없다(먼저 해제한다).
- **다른 회원이 쓰는 계정**: `reason=ACCOUNT_IN_USE`. 같은 계정을 두 회원이 동시에 연결해도 한 명만 붙고 다른 쪽은 `ACCOUNT_IN_USE`다(500이 아니다).
- **키가 없을 때**: 서버는 그대로 뜬다(`ExternalApiKeyChecker`가 비어 있는 이름만 WARN으로 남긴다). `GET`은 `configured:false`, `POST start`는 503, `DELETE`는 정상이다.
- **제한 시간**: GitHub 호출(토큰 교환·계정 조회)은 연결 3초·응답 머리글 3초이고 한 호출은 본문까지 6초 안에 끝나야 한다. 다른 주소로의 자동 이동은 따르지 않는다. 호출은 DB 트랜잭션 밖에서 한다.
- **동시성**: 연결·해제는 `users` 행 `FOR UPDATE`로 잠그고 ACTIVE를 다시 확인한 뒤(탈퇴와 겹치면 401) `oauth_account`를 읽고 쓴다. 탈퇴·링크·지원 상태와 같은 순서다.
- **삭제 연쇄**: 탈퇴하면 `oauth_account` 행이 지워진다(이미 있는 `WithdrawalService`의 삭제 줄). 연결을 해제해도 `evidence_link`(2.16)는 남는다. 토큰이 없으므로 GitHub 쪽 승인은 서버가 취소할 수 없고, 사용자가 GitHub 설정의 "승인된 앱"에서 직접 취소한다(S-33이 안내한다).
- **쓰이는 곳**: S-33에만 표시한다. 분석 점수·AI 브리핑·공유(S-32) 응답, 링크 목록(2.16)에는 쓰이지 않는다.
- **설계와 다른 점**: `GET`에 `configured` 필드를 더했다(설계는 `{connected, login, connectedAt}`). `reason=ALREADY_CONNECTED`를 더했다. 둘 다 화면이 사용자에게 정확한 안내를 주려는 것이다.
- **오류 코드**: 새로 생긴 것은 `GITHUB_NOT_CONFIGURED`(503)·`GITHUB_ALREADY_CONNECTED`(409)다. 콜백의 `reason` 값은 JSON 오류 코드가 아니라 이동 주소의 쿼리다. 화면 문구는 `githubConnectionRules.js`, mock은 `mock/githubConnectionStore.js`.

### 2.20 멘토 신청 = WT-07 (이인지)

일반 회원이 분야·경력·소개를 적어 멘토를 신청하면 운영자가 승인(역할을 `MENTOR`로 변경)하거나 반려한다. 승인은 기존 역할 변경(`PATCH /api/admin/users/{id}/role`)과 같은 서비스를 거치므로 "멘토로 지정되었어요" 알림이 한 번 간다. 회원당 대기(`PENDING`) 신청은 하나이고, 멘토·운영자는 신청할 수 없다. 회원 전용 API는 로그인 필요(401), 쓰기는 CSRF 필요(403), `/api/admin/**`는 운영자 전용(403). **확인 필요**: 반려 사유 길이(200자), 승인 시 신청 내용을 멘토 프로필에 보이는지(지금은 운영자 목록에만 보임).

| 메서드 | 경로 | 요청 | 응답 |
|---|---|---|---|
| POST | `/api/mentor-applications` | `{field, career, intro}` (분야 1~30자, 경력 한 줄 1~100자, 소개 1~500자, 앞뒤 공백 제거) | 201 `{id, field, career, intro, status, rejectReason, reviewedAt, createdAt}`. 빈칸·길이 초과 400 `VALIDATION_FAILED`, 대기 중 신청이 있으면 409 `MENTOR_APPLICATION_PENDING`, 멘토·운영자면 409 `MENTOR_APPLICATION_NOT_ALLOWED` |
| GET | `/api/mentor-applications/me` | - | 200 내 가장 최근 신청(위와 같은 모양, `status`는 `PENDING`·`APPROVED`·`REJECTED`). 신청한 적이 없으면 204 |
| GET | `/api/admin/mentor-applications?status=&page=&size=` | `status` 없으면 전체, 최신순, size 1~50(기본 20) | 200 `{content:[{id, userId, loginId, nickname, field, career, intro, status, rejectReason, reviewedAt, createdAt}], page, size, totalElements}`. 잘못된 `status` 400 `INVALID_STATUS`, 잘못된 쪽 400 `INVALID_PAGE`. 탈퇴한 회원의 신청은 빠진다 |
| POST | `/api/admin/mentor-applications/{id}/approve` | - | 204. 신청자를 `MENTOR`로 바꾸고 `MENTOR_ASSIGNED` 알림. 없는 신청 404 `MENTOR_APPLICATION_NOT_FOUND`, 이미 처리됨 409 `MENTOR_APPLICATION_ALREADY_REVIEWED`, 신청자가 그사이 운영자가 됐으면 409 `ADMIN_ROLE_LOCKED`(상태도 되돌아가 `PENDING`으로 남는다) |
| POST | `/api/admin/mentor-applications/{id}/reject` | 본문 없어도 됨. `{reason}`(선택, 200자 이하) | 204. 신청자에게 `MENTOR_APPLICATION_REJECTED` 알림. 오류는 승인과 같다 |

- 동시 처리: 상태 변경은 `UPDATE ... WHERE status='PENDING'`이라 두 운영자가 동시에 눌러도 한 쪽만 성공하고 다른 쪽은 409다. 같은 회원의 동시 신청은 `users` 행 잠금으로 한 줄로 세운다.
- 탈퇴하면 그 회원의 신청 행은 함께 지운다(소개·경력은 개인 내용).
- 테이블 `mentor_application`: 운영 DB는 `backend/migrations/2026-12-21-mentor-application.sql`. 알림 칸은 바꾸지 않는다(`type` VARCHAR(30)·`target_type` VARCHAR(20)에 새 값이 들어간다).
- 변경 기록: [실시간 알림과 멘토 신청](inji0212/changes/2026-12-21-실시간-알림과-멘토-신청.md)

---

## 3. ERD 초안 v1.3과 맞춘 값

아래 "반영한 값"대로 ERD 초안 v1.3을 고쳤다 (11/30).

| 대상 | ERD v1.3 (반영 전) | 통합명세서 16.3 | 반영한 값 |
|---|---|---|---|
| experiment.status | PLANNED·IN_PROGRESS·**DONE**·STOPPED | …·**COMPLETED**·STOPPED | `COMPLETED` |
| ai_job.status | PENDING·DONE·FAILED | QUEUED·RUNNING·SUCCEEDED·FAILED | `PENDING`·`RUNNING`·`SUCCEEDED`·`FAILED` |
| posting_requirement.review_status | PENDING·APPROVED·EDITED·EXCLUDED | PENDING·APPROVED·REJECTED | ERD 쪽 유지 (수정 이력 구분 가능) |
| analysis_snapshot 상태 | `stale` boolean | CURRENT·STALE·INVALIDATED | `status` varchar로 바꿈 (삭제된 근거 구분 필요) |
| posting_requirement 인용 위치 | 없음 | `span` | `quote_start`, `quote_end` 추가 |

## 4. 확정한 값 (11/30)

| 항목 | 결정 |
|---|---|
| `immersion`·`retryIntent` 척도 | 둘 다 1~5 |
| AI 결과 조회 방식 | 폴링(2초, 최대 60초). SSE는 쓰지 않음 (AI 결과에 한함. 헤더 벨 알림은 12/04 회의에서 SSE로 정했다, 2.15) |
| 실시간 공고(`/postings/live`) | 10분 캐시, 실패 시 마지막 성공 데이터 표시 |
| 데이터 내보내기(`/users/me/export`) | MVP에서 뺌 (여유 시 기능) |
| JL03 공고 검색 필터 | 직무·키워드·기술·필수/우대·경력·내 공백 역량, 마감 임박순(기본)·최신순·추천순(로그인), 마감 공고 기본 숨김, 실시간 탭은 NCS 고정 + 키워드 |
| 로그인·`/auth/me`·AI 작업 응답 모양 | 로그인·`/auth/me` = 200 `{id, loginId, nickname, role}` (`role`은 `USER`·`MENTOR`·`ADMIN`). `POST /ai-jobs` = 202 `{id, feature, status, result, error}` (조회와 같은 모양, W1-12에서 바꿈). `GET /ai-jobs/{id}` = `{id, feature, status, result, error}` (`result`는 `SUCCEEDED`일 때만, `error {code, message}`는 `FAILED`일 때만) |
