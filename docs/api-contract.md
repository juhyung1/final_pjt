# API 계약 v1 (2026-11-16 확정, 이후 변경은 이 문서에 기록)

기준: 계획서 4장 REST 표 + `docs/erd.md` + JWT 인증 설계. 공통 접두어 `/api`.

## 0. 공통 규칙
- 형식: JSON, UTF-8, 필드는 camelCase, ID는 숫자(Long)
- 시간: 한국 시간 `"2026-11-16T10:00:00"`, 날짜 `"2026-11-16"`
- 인증: HttpOnly 쿠키(access_token). 쓰기 요청(POST/PUT/PATCH/DELETE)은 `X-XSRF-TOKEN` 헤더 필수
- 권한 표기: 🌐 공개 · 👤 로그인 회원 · 🛠 ADMIN · ✍ 작성자/소유자 본인
- 성공 응답: 리소스를 그대로 반환(래퍼 없음). 생성 201 + 본문, 삭제 204 본문 없음
- 목록 페이징 응답:
```json
{ "items": [], "page": 1, "size": 20, "totalCount": 0 }
```
  쿼리 `page`(1부터, 기본 1, 최대 10000), `size`(기본 20, 최대 50). 범위를 벗어나면 400 (2026-11-24: page 상한 추가 — 아주 큰 값에서 500이 나던 것)

### 오류 응답 (모든 4xx·5xx 공통)
```json
{
  "status": 400,
  "code": "INVALID_INPUT",
  "message": "월은 1~12 사이여야 합니다.",
  "fieldErrors": [ { "field": "month", "reason": "1~12" } ],
  "path": "/api/seasons"
}
```
| HTTP | code | 상황 |
|---|---|---|
| 400 | INVALID_INPUT | 검증 실패(월 범위, 기간 역전, 목표 0 등) |
| 401 | UNAUTHENTICATED | 토큰 없음·만료·무효(탈퇴·로그아웃 포함) |
| 401 | LOGIN_FAILED | 아이디·비밀번호 불일치 또는 탈퇴 계정 |
| 403 | FORBIDDEN | 역할 부족, 남의 리소스 변경, CSRF 실패 |
| 404 | NOT_FOUND | 없는 리소스, 남의 개인 레시피 조회(존재 숨김) |
| 409 | DUPLICATE_LOGIN_ID | 아이디 중복 |
| 409 | CHALLENGE_NOT_ACTIVE | 진행 기간 밖 참여·후기 연결 |
| 409 | NOT_PARTICIPANT | 참여하지 않은 챌린지에 후기 연결 |
| 500 | INTERNAL_ERROR | 기타 서버 오류 |

### 공통 타입
- `MemberSummary`: `{ "userId": 2, "nickname": "A", "withdrawn": false }` (탈퇴 시 nickname "탈퇴 회원", withdrawn true)
- `AllergyVerdict`: `"CONTAINS" | "NEEDS_CHECK" | "NO_MATCH"`
- `AllergyFilter`: `"NOT_CONFIGURED" | "APPLIED"`

---

## 1. 인증·회원 (팀원2)
| 메서드 | 경로 | 권한 | 요청 | 응답 |
|---|---|---|---|---|
| POST | /auth/login | 🌐 | `{loginId, password}` | 200 `Me` + 쿠키 발급 / 401 LOGIN_FAILED |
| POST | /auth/refresh | 🌐(refresh 쿠키) | – | 204 + 새 쿠키 / 401 |
| POST | /auth/logout | 👤 | – | 204, token_version+1, 쿠키 삭제 |
| GET | /auth/csrf | 🌐 | – | 204, XSRF-TOKEN 쿠키 발급(앱 시작 시 1회) |
| POST | /users | 🌐 | `{loginId, password, name, nickname, allergenIds?}` | 201 `Me` + 로그인 쿠키 발급(가입 즉시 로그인) / 409 DUPLICATE_LOGIN_ID |
| GET | /users/me | 👤 | – | 200 `Me` |
| PATCH | /users/me | 👤 | `{nickname?, currentPassword?, newPassword?}` | 200 `Me` (비밀번호 변경 시 token_version+1 → 재로그인) |
| DELETE | /users/me | 👤 | `{password}` | 204, status=WITHDRAWN, token_version+1 |
| GET | /allergens | 🌐 | – | 200 `[{allergenId, code, name}]` |
| GET | /users/me/allergens | 👤 | – | 200 `{configured, allergenIds:[1,3]}` |
| PUT | /users/me/allergens | 👤 | `{allergenIds:[1,3]}` (빈 배열 = 전체 해제) | 200 `{configured:true, allergenIds}` / 400 허용 외 ID |

- 가입 검증: loginId 4~20자 영문소문자·숫자, password 8~64자, name 1~30자, nickname 2~15자
- 쿠키: `access_token`(path=/api, 30분), `refresh_token`(path=/api/auth, 7일), 둘 다 HttpOnly·SameSite=Lax
- 비밀번호 확인 실패(PATCH·DELETE /users/me)는 400 INVALID_INPUT, 메시지로 구분
- `allergenIds` 생략 = 건너뜀(configured=false), 빈 배열도 configured=false 유지(가입 시). PUT은 호출 자체가 '설정함'이라 configured=true
```json
// Me
{ "userId": 2, "loginId": "a", "name": "회원A", "nickname": "A", "role": "MEMBER", "allergyConfigured": true }
```

## 2. 팔로우·공개 프로필 (팀원2)
| 메서드 | 경로 | 권한 | 응답 |
|---|---|---|---|
| GET | /members/{id} | 🌐 | 200 `{userId, nickname, withdrawn, followerCount, followingCount, followedByMe, recentPosts:[PostSummary ≤5]}` |
| PUT | /members/{id}/follow | 👤 | 204 (이미 팔로우여도 204) / 400 자기 자신 / 404 |
| DELETE | /members/{id}/follow | 👤 | 204 (안 해도 204) |
| GET | /members/{id}/followers | 🌐 | 200 페이징 `MemberSummary` |
| GET | /members/{id}/following | 🌐 | 200 페이징 `MemberSummary` |
- 공개 프로필에 알레르기·아이디·이름 없음
- recentPosts는 최신순 5개(`GET /posts?authorId={id}`로 전체)
- 탈퇴 회원 프로필: 200, nickname "탈퇴 회원", withdrawn true, 수 0, followedByMe false, recentPosts는 남은 글. 탈퇴 회원 팔로우는 404
- 팔로워·팔로잉 수와 목록은 탈퇴하지 않은 회원만(관계 행은 지우지 않음), 최근 팔로우한 순

## 3. 제철 지도 (팀원1)
| 메서드 | 경로 | 권한 | 응답 |
|---|---|---|---|
| GET | /seasons?month=11 | 🌐 | 200 / 400(1~12 밖·누락) |
| GET | /ingredients/{id} | 🌐 | 200 `IngredientDetail` / 404 |
| GET | /ingredients?q=연 | 🌐 | 200 `[{ingredientId, name}]` (보유 재료 선택용 자동완성, 최대 20) |

```json
// GET /seasons?month=11 — 빈 달은 ingredients: []
{
  "month": 11,
  "ingredients": [
    { "ingredientId": 10, "name": "연근", "category": "채소", "imageUrl": null,
      "monthSourceUrl": "https://...",
      "regions": [
        { "regionId": 1, "sido": "전남광주통합특별시", "sigungu": "무안군",
          "lat": 34.99, "lng": 126.48, "sourceUrl": "https://..." }
      ] }
  ]
}
```
```json
// GET /ingredients/{id}
{ "ingredientId": 10, "name": "연근", "category": "채소", "description": "...", "imageUrl": null,
  "months": [11, 12], "monthSources": [{"month": 11, "sourceUrl": "https://..."}],
  "regions": [ /* 위와 동일 */ ],
  "recipes": [ { "recipeId": 102, "title": "연근전", "imageUrl": null } ],
  "challenges": [ { "challengeId": 1, "title": "...", "endDate": "2026-11-30" } ] }
```
- regions는 근거가 있는 산지만. 좌표 없는 재료는 regions [] 로 목록에만 표시
- recipes: 이 재료를 쓰는 공개 레시피 최대 12개(필수 재료로 쓰는 것 먼저 → recipeId 순). 전체는 `/recipes?ingredientId=`
- challenges: 이 재료가 대상이고 아직 끝나지 않은(end_date ≥ 오늘, 한국 날짜) 챌린지
- `/ingredients?q=`: 표준명·별칭 부분 일치(예: 계란 → 달걀), 앞부분 일치·짧은 이름 먼저. q 생략·공백이면 `[]`, 50자 초과 400

## 4. 레시피 조회·기본 추천 (팀원1)
| 메서드 | 경로 | 권한 | 응답 |
|---|---|---|---|
| GET | /recipes?ingredientId=10&ownedIds=10,20&page=1&size=20 | 🌐(로그인 시 알레르기 적용) | 200 `RecipeSearchResult` |
| GET | /recipes?q=전 | 🌐 | 이름 검색(ingredientId 없이), 같은 응답 형식 |
| GET | /recipes/{id} | 🌐 | 200 `RecipeDetail` / 404 (PERSONAL은 404) |

**후보 조건**: `ingredientId`(그 재료를 쓰는 레시피)·`q`(제목 부분 일치)는 함께 쓰면 AND. 둘 다 없고 `ownedIds`만 있으면 보유 재료를 하나 이상 쓰는 레시피, 셋 다 없으면 공개 레시피 전체.
`ownedIds` 최대 50개, `q` 최대 50자, `page` 1 이상, `size` 1~50 (밖이면 400).

**정렬 규칙(계획서 그대로)**: mappingComplete 후보를 missingCount 오름차순 → recipeId 오름차순, 그 뒤 매핑 불완전 후보(missing 필드 null). `ownedIds` 생략 = 빈 집합, 중복 ID는 1개로. 부족 계산은 `is_required = TRUE` 재료만. 기본 재료(물·얼음·소금·후추·식용유, 재료 표준명 기준)는 보유한 것으로 보고 세지 않는다(2026-11-19).

```json
// RecipeSearchResult — 계획서 검산 예시(필터 미설정, 연근·달걀 보유)
{
  "allergyFilter": "NOT_CONFIGURED",
  "excludedCount": 0,
  "page": 1, "size": 20, "totalCount": 2,
  "items": [
    { "recipeId": 102, "title": "예시 연근전", "imageUrl": null, "mappingComplete": true,
      "missingIngredients": ["밀가루"], "missingCount": 1 },
    { "recipeId": 101, "title": "예시 연근조림", "imageUrl": null, "mappingComplete": true,
      "missingIngredients": ["간장", "설탕"], "missingCount": 2 }
  ]
}
```
- 알레르기 APPLIED면 CONTAINS·NEEDS_CHECK 후보 제외, `excludedCount`로 제외 수 안내. 전부 제외 시 items [] + excludedCount > 0
- `totalCount` = 제외 후 남은 후보 수(페이지 수 계산용), `items`는 그중 page·size 만큼

```json
// RecipeDetail
{ "recipeId": 102, "type": "PUBLIC", "title": "예시 연근전", "cookMethod": "부치기", "dishType": "반찬",
  "servingsText": "2인분", "imageUrl": null, "sourceUrl": "https://...",
  "tip": "- 원문 활용 팁", "sourceRecipeId": null,
  "ingredients": [ { "lineNo": 1, "name": "연근", "amount": "100g", "ingredientId": 10, "required": true, "section": "주재료" } ],
  "steps": [ { "stepNo": 1, "description": "...", "imageUrl": null } ],
  "allergy": { "filter": "APPLIED", "verdict": "CONTAINS",
               "matches": [ { "allergen": "알류", "ingredientName": "달걀" } ],
               "needsCheck": [],
               "notice": "사용할 제품의 표시사항을 확인하세요." } }
```
- 비로그인·미설정: `allergy.filter = "NOT_CONFIGURED"`, verdict 없음(null)
- 판정(ALL-01, `data/README.md`): 모든 재료 줄(필수 여부 무관)을 본다. 회원 알레르기와 연결된 재료가 있으면 CONTAINS(`matches`), 연결은 없지만 미매핑이거나 재료가 UNREVIEWED면 `needsCheck`에 원문 이름 → NEEDS_CHECK, 그 외 NO_MATCH. CONTAINS가 우선이고 `needsCheck`는 함께 채운다
- 알레르기를 '없음'(빈 목록)으로 설정한 회원은 APPLIED + NO_MATCH
- `name`은 레시피 원문 재료명, `section`은 원문 섹션(주재료·양념 등, 없으면 null). `sourceRecipeId`는 개인 레시피 복사 원본(공개 레시피는 null)
- 상세는 제외하지 않고 판정 사유만 표시

## 5. 내 레시피북 (팀원1)
| 메서드 | 경로 | 권한 | 요청 | 응답 |
|---|---|---|---|---|
| GET | /me/recipes | 👤 | page,size | 200 페이징 `[{recipeId, title, imageUrl, sourceRecipeId, updatedAt}]` (최근 수정순) |
| POST | /me/recipes | 👤 | 복사 `{sourceRecipeId: 102}` 또는 새 작성 `RecipeForm` | 201 `RecipeDetail` / 404 원본 없음 |
| GET | /me/recipes/{id} | ✍ | – | 200 `RecipeDetail` + `sourceRecipeId` / 남의 것 404 |
| PUT | /me/recipes/{id} | ✍ | `RecipeForm` (전체 교체) | 200 `RecipeDetail` |
| DELETE | /me/recipes/{id} | ✍ | – | 204, 이후 조회 404 |
```json
// RecipeForm — 재료·단계는 통째로 교체(트랜잭션)
{ "title": "내 연근전", "servingsText": "2인분", "imageUrl": null, "tip": null,
  "ingredients": [ { "name": "연근", "amount": "150g", "ingredientId": 10, "required": true, "section": null } ],
  "steps": [ { "description": "연근을 얇게 썬다.", "imageUrl": null } ] }
```
- 재료 저장 시 ingredientId 없으면 서버가 표준명·별칭으로 매핑 시도 → 알레르기 재판정
- title 1~100자, ingredients 1~50개(name 1~100자, amount ≤50자), steps 1~20개(description 1~1000자), tip ≤2000자
- `required` 생략 = true. `ingredientId`를 주면 존재 확인(없으면 400), 안 주면 표준명·별칭과 **공백 뺀 정확 일치**로 매핑(부분 일치는 오매칭 때문에 안 함), 못 찾으면 null → 알레르기 '확인 필요'
- mappingComplete = 필수 재료가 전부 매핑됐는지 (부족 재료 계산 여부)
- 복사 원본은 공개 레시피 또는 내 개인 레시피만(그 외 404). 머리·재료·단계를 통째로 복사하고 sourceRecipeId = 원본
- PUT은 title·servingsText·imageUrl·tip·재료·단계를 교체. 복사로 가져온 cookMethod·dishType·sourceUrl은 유지
- POST 본문에 sourceRecipeId가 있으면 복사, 없으면 RecipeForm으로 검증 후 새 작성

## 6. AI 레시피 검색 (팀원1)
| 메서드 | 경로 | 권한 | 요청 | 응답 |
|---|---|---|---|---|
| POST | /ai/recipe-search | 🌐(로그인 시 알레르기 적용) | `{month: 11, selectedIngredientIds: [10], question: "두부를 쓰는 요리"}` | 200 `AiSearchResult` / 400 question 1~200자 |

```json
// AiSearchResult — status: OK | NO_RESULT | MODEL_ERROR (셋 다 HTTP 200)
{
  "status": "OK",
  "conditions": { "month": 11, "requiredIngredients": ["두부"], "excludedIngredients": [], "dishType": null },
  "allergyFilter": "NOT_CONFIGURED",
  "items": [ { "recipeId": 201, "title": "...", "reason": "11월 재료 연근과 두부를 함께 씁니다.", "sourceUrl": "https://..." } ],
  "fallback": null,
  "message": null
}
```
- NO_RESULT: items [], message "조건에 맞는 레시피가 없습니다."
- MODEL_ERROR: items [], `fallback` = 선택 재료 기준 `RecipeSearchResult`, message "AI 연결에 실패해 기본 추천을 보여 드립니다."
- reason은 모델 문장이어도 recipeId·title·sourceUrl은 DB 값만. 원문에 없는 조리 시간·산지는 응답에서 제외
- 서버 → 모델 호출 타임아웃 20초. 회원 알레르기 목록은 모델에 보내지 않음

## 7. 챌린지 (운영 팀원1 / 참여·집계 팀원2)
| 메서드 | 경로 | 권한 | 요청 | 응답 |
|---|---|---|---|---|
| GET | /challenges?status=ONGOING | 🌐 | status: UPCOMING·ONGOING·ENDED·생략=전체 | 200 페이징 `ChallengeSummary` |
| GET | /challenges/{id} | 🌐 | – | 200 `ChallengeDetail` |
| POST | /challenges | 🛠 | `{title, description, ingredientId?, startDate, endDate, targetCount, imageUrl?}` | 201 `ChallengeDetail` / 400 |
| DELETE | /challenges/{id} | 🛠 | – | 204 (참여 삭제, 후기는 일반 후기로 보존) |
| PUT | /challenges/{id}/participants/me | 👤 | – | 200 `Progress` (이미 참여해도 200, 수 증가 없음) / 409 CHALLENGE_NOT_ACTIVE |
| GET | /challenges/{id}/progress/me | 👤 | – | 200 `Progress` / 404 미참여 |
| GET | /challenges/{id}/posts | 🌐 | page,size | 200 페이징 `PostSummary` (인증 후기) |
```json
// ChallengeSummary
{ "challengeId": 1, "title": "11월 제철 요리 2일 후기", "imageUrl": null,
  "startDate": "2026-11-01", "endDate": "2026-11-30", "targetCount": 2,
  "status": "ONGOING", "participantCount": 12 }
// ChallengeDetail = ChallengeSummary + { description, ingredient: {ingredientId, name} | null, joinedByMe }
// Progress
{ "challengeId": 1, "joinedAt": "2026-11-02T09:00:00", "currentCount": 1, "targetCount": 2, "completed": false }
```
- status는 서버가 한국 날짜 기준으로 계산 (시작일·종료일 당일은 ONGOING)
- 목록 정렬: 진행 중 → 예정 → 종료, 그 안에서 종료일이 가까운 순(종료는 최근 종료 순)
- 등록 검증: title 1~100자, description ≤2000자, targetCount 1~100, 종료일 ≥ 시작일(위반 시 fieldErrors.field = endDate), 없는 ingredientId 400
- 참여는 ONGOING일 때만(UPCOMING·ENDED는 409 CHALLENGE_NOT_ACTIVE). 참여 응답 Progress는 이미 참여해도 200
- `/posts`(인증 후기)는 최신순, 기본 size 20
- currentCount = 참여 이후·기간 내 연결 후기의 서로 다른 한국 날짜 수

## 8. 게시글·댓글 (팀원2)
| 메서드 | 경로 | 권한 | 요청 | 응답 |
|---|---|---|---|---|
| GET | /posts?category=FREE | 🌐 | category: FREE·REVIEW·생략=전체, authorId?(그 회원의 글만), page,size | 200 페이징 `PostSummary` (최신순) |
| GET | /posts/{id} | 🌐 | – | 200 `PostDetail` |
| POST | /posts | 👤 | `{category, title, content, challengeId?}` | 201 `PostDetail` / 409 NOT_PARTICIPANT·CHALLENGE_NOT_ACTIVE |
| PATCH | /posts/{id} | ✍ | `{title?, content?}` | 200 `PostDetail` (challengeId·category 변경 불가) |
| DELETE | /posts/{id} | ✍·🛠 | – | 204, 댓글 함께 삭제, 달성도 재계산(조회 시 계산이라 자동) |
| GET | /posts/{id}/comments | 🌐 | page,size | 200 페이징 `Comment` (오래된순) |
| POST | /posts/{id}/comments | 👤 | `{content}` (1~1000자) | 201 `Comment` |
| PATCH | /comments/{id} | ✍ | `{content}` | 200 `Comment` |
| DELETE | /comments/{id} | ✍·🛠 | – | 204 |
```json
// PostSummary
{ "postId": 5, "category": "REVIEW", "title": "연근전 성공", "author": {"userId": 2, "nickname": "A", "withdrawn": false},
  "challenge": {"challengeId": 1, "title": "..."} , "commentCount": 3, "createdAt": "2026-11-03T10:00:00" }
// PostDetail = PostSummary + { content, updatedAt, mine }
// Comment
{ "commentId": 9, "postId": 5, "author": {"userId": 3, "nickname": "B", "withdrawn": false},
  "content": "좋아요", "createdAt": "...", "updatedAt": "...", "mine": false }
```
- challengeId가 있으면 category는 REVIEW로 강제
- title 1~100자, content 1~10000자 (앞뒤 공백 제거 후 저장, 공백만은 400)
- challengeId 검사 순서: 없는 챌린지 400 INVALID_INPUT → 진행 중 아님 409 CHALLENGE_NOT_ACTIVE → 미참여 409 NOT_PARTICIPANT
- PATCH: 보낸 필드만 변경(null = 그대로), 둘 다 생략하면 400(fieldErrors.field = anyField). 수정은 작성자만(남은 403)
- DELETE(게시글·댓글): 작성자 또는 🛠 운영자(관리용). 그 밖은 403
- 없는 게시글의 댓글 조회·작성은 404. category 값이 FREE·REVIEW가 아니면 400
- 탈퇴 회원의 글·댓글은 남고 author는 "탈퇴 회원"으로 표시

---

## 계획서 대비 변경점
| 항목 | 계획서 | 확정 | 이유 |
|---|---|---|---|
| 기본 추천 응답 | 배열 | `{allergyFilter, excludedCount, items}` | 필터 상태·전체 제외 안내를 화면에 표시해야 함 |
| AI 오류 | 장애 안내 | HTTP 200 + status MODEL_ERROR + fallback | 화면 분기 단순화, 기본 추천 즉시 제공 |
| 인증 | 세션 | JWT 쿠키 + /auth/refresh, /auth/csrf | 인증 방식 결정 |
| 게시글 | challengeId 선택 | + category FREE/REVIEW | 게시판 2종 결정 |
| 남의 개인 레시피 | – | 403 대신 404 | 존재 여부 노출 방지 |
| 레시피 목록 페이징 | size만 | + page, totalCount (2026-11-19) | 전체·검색 결과가 수백 건이라 페이지 이동 필요 |
| RecipeDetail | – | + servingsText, tip, sourceRecipeId, ingredients[].section (2026-11-19) | 원문 섹션·활용 팁 표시, 레시피북과 형식 공유 |
| 게시글 목록 | category | + authorId (2026-11-19) | 공개 프로필 '글 모두 보기' |
| 게시글·댓글 삭제 권한 | 작성자 | 작성자 + 운영자 (2026-11-19) | 부적절한 글 관리 |
| RecipeForm·내 레시피 목록 | – | + tip, ingredients[].section, steps[].imageUrl / 목록 + imageUrl (2026-11-19) | 복사한 레시피를 고쳐도 팁·섹션·단계 사진이 사라지지 않게, 목록 카드 이미지 |
| 목록 page | 1 이상 | 1~10000 (2026-11-24) | 아주 큰 page(예: 2147483647)에서 위치 계산이 넘쳐 500이 나던 것을 400으로 |

## Swagger
- springdoc-openapi로 `/swagger-ui.html` 제공(개발 환경), 이 문서와 어긋나면 이 문서를 먼저 수정한 뒤 코드 반영
