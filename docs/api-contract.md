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
  쿼리 `page`(1부터, 기본 1), `size`(기본 20, 최대 50)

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
| POST | /users | 🌐 | `{loginId, password, name, nickname, allergenIds?}` | 201 `Me` / 409 DUPLICATE_LOGIN_ID |
| GET | /users/me | 👤 | – | 200 `Me` |
| PATCH | /users/me | 👤 | `{nickname?, currentPassword?, newPassword?}` | 200 `Me` (비밀번호 변경 시 token_version+1 → 재로그인) |
| DELETE | /users/me | 👤 | `{password}` | 204, status=WITHDRAWN, token_version+1 |
| GET | /allergens | 🌐 | – | 200 `[{allergenId, code, name}]` |
| GET | /users/me/allergens | 👤 | – | 200 `{configured, allergenIds:[1,3]}` |
| PUT | /users/me/allergens | 👤 | `{allergenIds:[1,3]}` (빈 배열 = 전체 해제) | 200 `{configured:true, allergenIds}` / 400 허용 외 ID |

- 가입 검증: loginId 4~20자 영문소문자·숫자, password 8~64자, nickname 2~15자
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

## 4. 레시피 조회·기본 추천 (팀원1)
| 메서드 | 경로 | 권한 | 응답 |
|---|---|---|---|
| GET | /recipes?ingredientId=10&ownedIds=10,20&size=20 | 🌐(로그인 시 알레르기 적용) | 200 `RecipeSearchResult` |
| GET | /recipes?q=전 | 🌐 | 이름 검색(ingredientId 없이), 같은 응답 형식 |
| GET | /recipes/{id} | 🌐 | 200 `RecipeDetail` / 404 (PERSONAL은 404) |

**정렬 규칙(계획서 그대로)**: mappingComplete 후보를 missingCount 오름차순 → recipeId 오름차순, 그 뒤 매핑 불완전 후보(missing 필드 null). `ownedIds` 생략 = 빈 집합, 중복 ID는 1개로. 부족 계산은 `is_required = TRUE` 재료만.

```json
// RecipeSearchResult — 계획서 검산 예시(필터 미설정, 연근·달걀 보유)
{
  "allergyFilter": "NOT_CONFIGURED",
  "excludedCount": 0,
  "items": [
    { "recipeId": 102, "title": "예시 연근전", "imageUrl": null, "mappingComplete": true,
      "missingIngredients": ["밀가루"], "missingCount": 1 },
    { "recipeId": 101, "title": "예시 연근조림", "imageUrl": null, "mappingComplete": true,
      "missingIngredients": ["간장", "설탕"], "missingCount": 2 }
  ]
}
```
- 알레르기 APPLIED면 CONTAINS·NEEDS_CHECK 후보 제외, `excludedCount`로 제외 수 안내. 전부 제외 시 items [] + excludedCount > 0

```json
// RecipeDetail
{ "recipeId": 102, "type": "PUBLIC", "title": "예시 연근전", "cookMethod": "부치기", "dishType": "반찬",
  "imageUrl": null, "sourceUrl": "https://...",
  "ingredients": [ { "lineNo": 1, "name": "연근", "amount": "100g", "ingredientId": 10, "required": true } ],
  "steps": [ { "stepNo": 1, "description": "...", "imageUrl": null } ],
  "allergy": { "filter": "APPLIED", "verdict": "CONTAINS",
               "matches": [ { "allergen": "알류", "ingredientName": "달걀" } ],
               "needsCheck": [],
               "notice": "사용할 제품의 표시사항을 확인하세요." } }
```
- 비로그인·미설정: `allergy.filter = "NOT_CONFIGURED"`, verdict 없음(null)
- 상세는 제외하지 않고 판정 사유만 표시

## 5. 내 레시피북 (팀원1)
| 메서드 | 경로 | 권한 | 요청 | 응답 |
|---|---|---|---|---|
| GET | /me/recipes | 👤 | page,size | 200 페이징 `[{recipeId, title, sourceRecipeId, updatedAt}]` |
| POST | /me/recipes | 👤 | 복사 `{sourceRecipeId: 102}` 또는 새 작성 `RecipeForm` | 201 `RecipeDetail` / 404 원본 없음 |
| GET | /me/recipes/{id} | ✍ | – | 200 `RecipeDetail` + `sourceRecipeId` / 남의 것 404 |
| PUT | /me/recipes/{id} | ✍ | `RecipeForm` (전체 교체) | 200 `RecipeDetail` |
| DELETE | /me/recipes/{id} | ✍ | – | 204, 이후 조회 404 |
```json
// RecipeForm — 재료·단계는 통째로 교체(트랜잭션)
{ "title": "내 연근전", "servingsText": "2인분", "imageUrl": null,
  "ingredients": [ { "name": "연근", "amount": "150g", "ingredientId": 10, "required": true } ],
  "steps": [ { "description": "연근을 얇게 썬다." } ] }
```
- 재료 저장 시 ingredientId 없으면 서버가 표준명·별칭으로 매핑 시도 → 알레르기 재판정
- title 1~100자, ingredients 1개 이상, steps 1~20개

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
- status는 서버가 한국 날짜 기준으로 계산
- currentCount = 참여 이후·기간 내 연결 후기의 서로 다른 한국 날짜 수

## 8. 게시글·댓글 (팀원2)
| 메서드 | 경로 | 권한 | 요청 | 응답 |
|---|---|---|---|---|
| GET | /posts?category=FREE | 🌐 | category: FREE·REVIEW·생략=전체, page,size | 200 페이징 `PostSummary` (최신순) |
| GET | /posts/{id} | 🌐 | – | 200 `PostDetail` |
| POST | /posts | 👤 | `{category, title, content, challengeId?}` | 201 `PostDetail` / 409 NOT_PARTICIPANT·CHALLENGE_NOT_ACTIVE |
| PATCH | /posts/{id} | ✍ | `{title?, content?}` | 200 `PostDetail` (challengeId·category 변경 불가) |
| DELETE | /posts/{id} | ✍ | – | 204, 댓글 함께 삭제, 달성도 재계산(조회 시 계산이라 자동) |
| GET | /posts/{id}/comments | 🌐 | page,size | 200 페이징 `Comment` (오래된순) |
| POST | /posts/{id}/comments | 👤 | `{content}` (1~1000자) | 201 `Comment` |
| PATCH | /comments/{id} | ✍ | `{content}` | 200 `Comment` |
| DELETE | /comments/{id} | ✍ | – | 204 |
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
- title 1~100자, content 1자 이상

---

## 계획서 대비 변경점
| 항목 | 계획서 | 확정 | 이유 |
|---|---|---|---|
| 기본 추천 응답 | 배열 | `{allergyFilter, excludedCount, items}` | 필터 상태·전체 제외 안내를 화면에 표시해야 함 |
| AI 오류 | 장애 안내 | HTTP 200 + status MODEL_ERROR + fallback | 화면 분기 단순화, 기본 추천 즉시 제공 |
| 인증 | 세션 | JWT 쿠키 + /auth/refresh, /auth/csrf | 인증 방식 결정 |
| 게시글 | challengeId 선택 | + category FREE/REVIEW | 게시판 2종 결정 |
| 남의 개인 레시피 | – | 403 대신 404 | 존재 여부 노출 방지 |

## Swagger
- springdoc-openapi로 `/swagger-ui.html` 제공(개발 환경), 이 문서와 어긋나면 이 문서를 먼저 수정한 뒤 코드 반영
