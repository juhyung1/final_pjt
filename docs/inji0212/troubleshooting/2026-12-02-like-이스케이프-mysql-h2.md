# 회원 검색 LIKE 이스케이프를 MySQL과 H2에서 같게 맞춘 기록

> 소급 기록 (2026-12-03 작성, 근거: PR·커밋·리뷰·대화 기록)

- 관련: WBS W3-04 · 브랜치 `feature/(Jira 키)-member-role`(W3-04) · [PR #65](https://github.com/juhyung1/final_pjt/pull/65) · 커밋 [`2f2c4ae`](https://github.com/juhyung1/final_pjt/commit/2f2c4ae253aff5c752539e3c3d6c4e90440f3e0f)(기능), [`f94eca1`](https://github.com/juhyung1/final_pjt/commit/f94eca111434890e1bb354597b96bc3fa27f9d53)(master 병합)
- 기록 주체: inji0212

## 1. LIKE 이스케이프 문자를 `'\\'`에서 `'!'`로 바꿨다 (커밋 전 방식 변경)

### 한 줄 요약
"`ESCAPE '\\'`로 썼다 → `\`는 MySQL 문자열 안에서 이미 특별한 뜻이라 MySQL과 H2가 다르게 해석한다 → `ESCAPE '!'`로 바꿨다"

### 증상
`GET /api/admin/users?keyword=`에서 `%`·`_`를 글자 그대로 검색하려고 `AdminUserMapper.xml`에 처음 `ESCAPE '\\'`를 썼다(대화 기록 2026-12-02 20:41~20:42 KST 시점의 파일 내용). 실제 실패한 테스트나 에러 메시지는 확인 못 함. 테스트 DB(H2)와 운영 DB(MySQL)에서 결과가 달라질 위험을 보고 커밋 전에 바꿨다.

### 조사 근거
- 대화 기록(W3-04 작업 세션): 처음 쓴 `ESCAPE '\\'` → 11:46 설명에서 `ESCAPE '!'`로 바뀌었다고 명시.
- 최종 코드: `backend/src/main/resources/mapper/auth/AdminUserMapper.xml`의 주석("이스케이프 문자는 MySQL·H2 모두 같은 뜻인 '!' 를 쓴다")과 `AdminUserService.escapeLike`.
- 결정 기록 `docs/inji0212/decisions/2026-12-02-회원-권한-API.md` 4절 "LIKE 이스케이프" 행.

### 원인
- 직접 원인: SQL 문자열 리터럴 안의 `\`는 MySQL에서 이스케이프 시작 문자다. `'\\'`가 한 글자 `\`가 되는지 두 글자로 남는지 DB와 설정에 따라 달라진다.
- 근본 원인: 테스트는 H2(MySQL 모드), 운영은 MySQL이라 같은 SQL이 같은 뜻이라는 보장이 없다. 실제 MySQL에서의 동작은 PR 본문대로 미검증이다.

### 시도와 결과
- 처음 방식: 서비스에서 `%`→`\%`로 바꾸고 SQL에 `ESCAPE '\\'`.
- 문제: DB별 문자열 해석 차이(위 원인). 바꾸기 전에 이 방식으로 실패를 재현한 기록은 확인 못 함.
- 바꾼 방식: 이스케이프 문자로 `!`를 쓴다. 서비스는 `!`→`!!`, `%`→`!%`, `_`→`!_` 순서로 바꾼다. `!`는 두 DB에서 뜻이 같다.
- 버린 방식 `\`의 이유: 위와 같다.

### 해결과 검증
`AdminUserMapper.xml`
```diff
-      AND (u.login_id LIKE CONCAT('%', #{keyword}, '%') ESCAPE '\\'
-        OR u.nickname LIKE CONCAT('%', #{keyword}, '%') ESCAPE '\\')
+      AND (u.login_id LIKE CONCAT('%', #{keyword}, '%') ESCAPE '!'
+        OR u.nickname LIKE CONCAT('%', #{keyword}, '%') ESCAPE '!')
```
`AdminUserService.java`
```java
return value.replace("!", "!!").replace("%", "!%").replace("_", "!_");
```
- 검증: `AdminUserApiTest`(8개 중 `%`·`_` 글자 검색 포함) 통과, 전체 `./gradlew test` 159개 중 실패 0, 건너뜀 1(PR 본문). 실제 MySQL 확인은 미실행.
- 위 diff는 최종 코드와 대화 기록의 처음 내용을 합쳐 정리한 것이다(커밋 전 변경이라 커밋 diff에는 `!` 버전만 있다).

### 개념 메모
- SQL `LIKE`에서 `%`는 아무 글자, `_`는 한 글자다. 사용자 입력을 그대로 넣으면 `%` 검색이 전체 회원을 반환하므로 `ESCAPE`로 "뒤 글자는 진짜 글자"라고 알려 준다. `#{}` 바인딩은 인젝션을 막지만 와일드카드는 막지 못한다.
- `\`처럼 DB가 문자열 단계에서 따로 해석하는 문자는 이스케이프 문자로 피한다.

### 재발 방지
- [ ] LIKE 검색을 새로 만들면 이스케이프 문자는 `!`로 통일하고 `%`·`_` 글자 검색 테스트를 넣는다.
- [ ] H2에서만 도는 테스트는 PR 본문 "미실행"에 MySQL 미검증을 적는다.

## 2. 역할이 바뀐 회원의 기존 세션은 다음 요청부터 반영된다 (설계 선택)

### 한 줄 요약
"MENTOR를 회수해도 이미 로그인한 세션이 남는다 → `SecurityConfig` 필터가 요청마다 `users`에서 `role`을 다시 읽는다 → 추가 코드 없이 다음 요청부터 반영된다"

### 증상
버그가 아니라 선택지 정리다. 운영자가 역할을 바꾼 뒤 그 회원의 기존 세션 권한이 언제 바뀌는지 정해야 했다.

### 조사 근거
- 결정 기록 3절: 세션 강제 만료(A), 다음 요청에서 DB 역할로 갱신(B), 재로그인 때만 반영(C) 비교.
- 테스트 `AdminUserApiTest.역할이_바뀌면_기존_세션의_다음_요청부터_반영된다`.
- PR #65 본문 "선택 이유와 고려한 대안".

### 원인
- 직접 원인: 해당 없음(설계 질문).
- 근본 원인: 세션에 권한이 들어 있으면 DB 변경이 바로 반영되지 않는다.

### 시도와 결과
- A 세션 강제 만료: 고르지 않음. 다른 사용자의 세션을 찾아 지우는 기능(SessionRegistry 등)을 새로 만들어야 한다.
- B 요청마다 다시 읽기: 채택. 필터가 이미 이렇게 동작해 추가 코드가 없다.
- C 재로그인 때 반영: 고르지 않음. MENTOR 회수가 늦어 안전하지 않다.
- 감수한 단점: 요청마다 `users` 조회 비용, 바뀐 회원이 다음 요청 전까지 이전 화면 상태를 본다.

### 해결과 검증
추가 코드 없음. `AdminUserApiTest.역할이_바뀌면_기존_세션의_다음_요청부터_반영된다` 통과(H2).

### 개념 메모
- 권한을 세션에 넣어 두면 빠르지만 회수가 늦다. 요청마다 DB에서 다시 읽으면 즉시 반영되지만 요청당 쿼리가 늘어난다. 즉시 차단이 필요해지면 세션 강제 만료(A)를 다시 본다.

### 재발 방지
- [ ] 권한 회수가 즉시 필요한 기능이 생기면 결정 기록 3절을 다시 검토한다.

## 3. 상태 충돌은 409로 구분했다

대상이 ADMIN이면 403(요청자 권한 부족)·400(입력 오류)과 구분해 409 `ADMIN_ROLE_LOCKED`를 썼다(명세 1.4의 "상태 충돌", 결정 기록 2절).

## 4. CI `review-watch` 실패와 PR 본문의 "rebase" 표기

- `review-watch` run [46874734329](https://github.com/juhyung1/final_pjt/actions/runs/46874734329)이 `HTTP 403`으로 실패했다. 알림 워크플로 문제이고 이 PR 코드와 무관하다(대화 기록: `Backend build and test`·`Frontend lint and build`는 통과). 403의 정확한 사유는 (추정) Codex 사용량 한도 등 알림 쪽 권한 문제이며 로그로 확인 못 함. 이후 push한 `f94eca1`에서는 통과했다(대화 기록, 팀의 #66 수정). 내용은 GitHub 이슈 [#148](https://github.com/juhyung1/final_pjt/issues/148)에서 다룬다.
- PR 본문 검증 칸에는 "origin/master로 rebase했다"고 적었지만 실제로는 merge 커밋 `f94eca1`(부모 `2f2c4ae`, `ba7d042`)이다. 이미 공유된 브랜치라 강제 push를 피하려고 merge를 썼다(대화 기록). 기록은 사실 기준으로 읽는다.

## 관련 기록
- [회원 권한 API 결정](../decisions/2026-12-02-회원-권한-API.md)
