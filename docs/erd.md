# ERD v1 (2026-11-16)

컬럼·타입·제약의 기준은 **`db/schema.sql`** 이다. 이 문서는 관계와 설계 규칙만 정리한다. 스키마를 바꾸면 schema.sql을 먼저 수정하고 이 문서의 규칙 표를 맞춘다.

## 관계도
```mermaid
erDiagram
    USERS ||--o{ USER_ALLERGENS : selects
    ALLERGENS ||--o{ USER_ALLERGENS : ""
    USERS ||--o{ FOLLOWS : follower
    USERS ||--o{ FOLLOWS : following

    INGREDIENTS ||--o{ INGREDIENT_ALIASES : "matched by"
    INGREDIENTS ||--o{ INGREDIENT_MONTHS : "listed in"
    INGREDIENTS ||--o{ INGREDIENT_REGIONS : "produced in"
    REGIONS ||--o{ INGREDIENT_REGIONS : ""
    INGREDIENTS ||--o{ INGREDIENT_ALLERGENS : contains
    ALLERGENS ||--o{ INGREDIENT_ALLERGENS : ""

    USERS |o--o{ RECIPES : owns
    RECIPES |o--o{ RECIPES : "copied from"
    RECIPES ||--|{ RECIPE_INGREDIENTS : has
    INGREDIENTS |o--o{ RECIPE_INGREDIENTS : "mapped to"
    RECIPES ||--o{ RECIPE_STEPS : has

    USERS ||--o{ CHALLENGES : creates
    INGREDIENTS |o--o{ CHALLENGES : features
    CHALLENGES ||--o{ CHALLENGE_MEMBERS : ""
    USERS ||--o{ CHALLENGE_MEMBERS : joins

    USERS ||--o{ POSTS : writes
    CHALLENGES |o--o{ POSTS : "verified by"
    POSTS ||--o{ COMMENTS : has
    USERS ||--o{ COMMENTS : writes
```

## 테이블 (19개)
| 영역 | 테이블 | 담당 |
|---|---|---|
| 회원 | users, allergens, user_allergens, follows | 팀원2 |
| 제철·지역 | ingredients, ingredient_aliases, ingredient_match_blocks, ingredient_months, regions, ingredient_regions, ingredient_allergens | 조회 팀원1 / 적재 팀원2 |
| 레시피 | recipes, recipe_ingredients, recipe_steps | 팀원1 |
| 챌린지 | challenges, challenge_members | 운영 팀원1 / 참여 팀원2 |
| 커뮤니티 | posts, comments | 팀원2 |
| 운영 | import_runs | 팀원2 |

## 결정 사항
- `recipe_ingredients.is_required`: 기본 TRUE, '약간·적당량' 등 정성 분량만 FALSE
- `posts.category`: FREE(자유) / REVIEW(요리 후기). 챌린지 연결 글은 REVIEW
- `challenges.image_url`: URL 입력 방식(파일 업로드 없음)
- 회원은 소프트 삭제(status). CHECK가 걸린 FK 컬럼(follows, recipes.owner_id)은 MySQL 제약상 참조 동작 없음

## 계획서 규칙 → 설계 대응
| 규칙 | 설계 |
|---|---|
| 같은 재료·월 중복 금지 | ingredient_months 복합 PK |
| 수집 재실행 시 중복 없음 | ingredients.source_fdmt_sn, recipes(source_type, source_key) UNIQUE |
| 공공 원본과 사본 독립 | 복사 시 recipes·재료·단계 행을 새로 생성, source_recipe_id만 연결 |
| PUBLIC은 소유자 없음, PERSONAL은 소유자 필수 | recipes CHECK |
| 미매핑 레시피는 부족 수 null | mapping_complete = FALSE |
| 알레르기 미설정 ≠ 없음 | users.allergy_configured |
| 확인 필요 판정 | recipe_ingredients.ingredient_id NULL 또는 ingredients.allergen_review = UNREVIEWED |
| 탈퇴 즉시 차단 | users.status + token_version |
| 같은 날 후기 2건은 1회 | 조회 시 COUNT(DISTINCT DATE(created_at)) |
| 챌린지 삭제 시 글 보존 | posts.challenge_id ON DELETE SET NULL, challenge_members CASCADE |
| 글 삭제 시 댓글 정리 | comments ON DELETE CASCADE |
