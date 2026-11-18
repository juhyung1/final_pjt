-- =========================================================
-- 제철 한 상 · DB Schema (MySQL 8.0+)
-- 기준: claude/ERD-초안.md (2026-11-16)
-- 문자셋 utf8mb4, 시간은 Asia/Seoul 기준 DATETIME
-- 실행: mysql -u root -p < db/schema.sql
-- =========================================================

DROP DATABASE IF EXISTS jecheol;
CREATE DATABASE jecheol DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
USE jecheol;

-- ---------------------------------------------------------
-- 1. 회원
-- ---------------------------------------------------------
CREATE TABLE users (
    user_id            BIGINT       NOT NULL AUTO_INCREMENT,
    login_id           VARCHAR(30)  NOT NULL,
    password_hash      VARCHAR(100) NOT NULL COMMENT 'BCrypt',
    name               VARCHAR(30)  NOT NULL,
    nickname           VARCHAR(30)  NOT NULL,
    role               ENUM('MEMBER','ADMIN')      NOT NULL DEFAULT 'MEMBER',
    status             ENUM('ACTIVE','WITHDRAWN')  NOT NULL DEFAULT 'ACTIVE',
    token_version      INT          NOT NULL DEFAULT 0 COMMENT '로그아웃·탈퇴·비밀번호 변경 시 +1 → 기존 JWT 무효',
    allergy_configured BOOLEAN      NOT NULL DEFAULT FALSE COMMENT 'FALSE = 알레르기 필터 미설정',
    created_at         DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at         DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    withdrawn_at       DATETIME     NULL,
    PRIMARY KEY (user_id),
    UNIQUE KEY uk_users_login_id (login_id)
) ENGINE=InnoDB;

CREATE TABLE allergens (
    allergen_id   BIGINT      NOT NULL AUTO_INCREMENT,
    code          VARCHAR(20) NOT NULL COMMENT '예: EGG, MILK',
    name          VARCHAR(30) NOT NULL COMMENT '화면 표시명, 예: 알류(달걀)',
    display_order INT         NOT NULL DEFAULT 0,
    PRIMARY KEY (allergen_id),
    UNIQUE KEY uk_allergens_code (code)
) ENGINE=InnoDB;

CREATE TABLE user_allergens (
    user_id     BIGINT NOT NULL,
    allergen_id BIGINT NOT NULL,
    PRIMARY KEY (user_id, allergen_id),
    CONSTRAINT fk_ua_user     FOREIGN KEY (user_id)     REFERENCES users (user_id)         ON DELETE CASCADE,
    CONSTRAINT fk_ua_allergen FOREIGN KEY (allergen_id) REFERENCES allergens (allergen_id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- CHECK에 쓰인 컬럼은 FK 참조 동작(CASCADE 등)을 둘 수 없어 기본값(RESTRICT) 사용.
-- 회원은 소프트 삭제(status)라 실제 행 삭제가 없음.
CREATE TABLE follows (
    follower_id  BIGINT   NOT NULL,
    following_id BIGINT   NOT NULL,
    created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (follower_id, following_id),
    KEY idx_follows_following (following_id),
    CONSTRAINT fk_follows_follower  FOREIGN KEY (follower_id)  REFERENCES users (user_id),
    CONSTRAINT fk_follows_following FOREIGN KEY (following_id) REFERENCES users (user_id),
    CONSTRAINT ck_follows_not_self  CHECK (follower_id <> following_id)
) ENGINE=InnoDB;

-- ---------------------------------------------------------
-- 2. 제철·지역
-- ---------------------------------------------------------
CREATE TABLE ingredients (
    ingredient_id   BIGINT       NOT NULL AUTO_INCREMENT,
    name            VARCHAR(50)  NOT NULL COMMENT '표준 재료명',
    category        VARCHAR(20)  NULL COMMENT '채소·과일·수산·축산·곡물 등',
    source_fdmt_sn  VARCHAR(20)  NULL COMMENT '이달의 식재료 원천 순번',
    description     TEXT         NULL,
    image_url       VARCHAR(500) NULL,
    allergen_review ENUM('UNREVIEWED','REVIEWED') NOT NULL DEFAULT 'UNREVIEWED',
    updated_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (ingredient_id),
    UNIQUE KEY uk_ingredients_name (name),
    UNIQUE KEY uk_ingredients_fdmt_sn (source_fdmt_sn)
) ENGINE=InnoDB;

CREATE TABLE ingredient_aliases (
    alias_id      BIGINT      NOT NULL AUTO_INCREMENT,
    ingredient_id BIGINT      NOT NULL,
    alias         VARCHAR(50) NOT NULL COMMENT '예: 계란 → 달걀',
    PRIMARY KEY (alias_id),
    UNIQUE KEY uk_alias (alias),
    CONSTRAINT fk_alias_ingredient FOREIGN KEY (ingredient_id) REFERENCES ingredients (ingredient_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE ingredient_match_blocks (
    block_id BIGINT       NOT NULL AUTO_INCREMENT,
    pattern  VARCHAR(50)  NOT NULL COMMENT '부분 일치로 오매칭되는 원문, 예: 겨잣가루',
    note     VARCHAR(200) NULL     COMMENT '예: 잣으로 매칭 금지',
    PRIMARY KEY (block_id),
    UNIQUE KEY uk_block_pattern (pattern)
) ENGINE=InnoDB;

CREATE TABLE ingredient_months (
    ingredient_id BIGINT       NOT NULL,
    month         TINYINT      NOT NULL,
    source_url    VARCHAR(500) NULL,
    PRIMARY KEY (ingredient_id, month),
    KEY idx_im_month (month),
    CONSTRAINT fk_im_ingredient FOREIGN KEY (ingredient_id) REFERENCES ingredients (ingredient_id) ON DELETE CASCADE,
    CONSTRAINT ck_im_month CHECK (month BETWEEN 1 AND 12)
) ENGINE=InnoDB;

CREATE TABLE regions (
    region_id    BIGINT        NOT NULL AUTO_INCREMENT,
    adm_code     VARCHAR(10)   NOT NULL COMMENT 'SGIS 시군구 코드 (sggcd, 5자리)',
    sido_name    VARCHAR(30)   NOT NULL,
    sigungu_name VARCHAR(30)   NOT NULL,
    latitude     DECIMAL(10,7) NOT NULL COMMENT 'WGS84',
    longitude    DECIMAL(10,7) NOT NULL COMMENT 'WGS84',
    coord_source VARCHAR(200)  NOT NULL COMMENT 'SGIS 경계 중심점 (vuski/admdongkor), CC BY 4.0',
    PRIMARY KEY (region_id),
    UNIQUE KEY uk_regions_adm_code (adm_code)
) ENGINE=InnoDB;

CREATE TABLE ingredient_regions (
    ingredient_id BIGINT       NOT NULL,
    region_id     BIGINT       NOT NULL,
    source_url    VARCHAR(500) NOT NULL COMMENT '산지 근거',
    base_year     SMALLINT     NULL,
    PRIMARY KEY (ingredient_id, region_id),
    KEY idx_ir_region (region_id),
    CONSTRAINT fk_ir_ingredient FOREIGN KEY (ingredient_id) REFERENCES ingredients (ingredient_id) ON DELETE CASCADE,
    CONSTRAINT fk_ir_region     FOREIGN KEY (region_id)     REFERENCES regions (region_id)         ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE ingredient_allergens (
    ingredient_id BIGINT       NOT NULL,
    allergen_id   BIGINT       NOT NULL,
    evidence      VARCHAR(500) NULL COMMENT '매핑 근거',
    PRIMARY KEY (ingredient_id, allergen_id),
    KEY idx_ia_allergen (allergen_id),
    CONSTRAINT fk_ia_ingredient FOREIGN KEY (ingredient_id) REFERENCES ingredients (ingredient_id) ON DELETE CASCADE,
    CONSTRAINT fk_ia_allergen   FOREIGN KEY (allergen_id)   REFERENCES allergens (allergen_id)     ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------
-- 3. 레시피
-- ---------------------------------------------------------
-- owner_id는 CHECK에 쓰여 FK 참조 동작 없이 둠(회원은 소프트 삭제).
CREATE TABLE recipes (
    recipe_id        BIGINT       NOT NULL AUTO_INCREMENT,
    type             ENUM('PUBLIC','PERSONAL') NOT NULL,
    source_type      ENUM('FOODMONTH','COOKRCP01') NULL COMMENT 'PUBLIC 원천: FOODMONTH=이달의 식재료, COOKRCP01=식품안전나라',
    source_key       VARCHAR(20)  NULL COMMENT '원천 레시피 번호 (recipeSn / RCP_SEQ)',
    owner_id         BIGINT       NULL,
    source_recipe_id BIGINT       NULL COMMENT '복사 원본',
    title            VARCHAR(100) NOT NULL,
    cook_method      VARCHAR(20)  NULL COMMENT 'RCP_WAY2',
    dish_type        VARCHAR(20)  NULL COMMENT 'RCP_PAT2',
    servings_text    VARCHAR(50)  NULL,
    image_url        VARCHAR(500) NULL,
    source_url       VARCHAR(500) NULL,
    parts_raw        TEXT         NULL COMMENT '재료 원문 (matrlInfo / RCP_PARTS_DTLS)',
    tip              TEXT         NULL COMMENT '활용 팁 원문 (grpMlsvApplc)',
    mapping_complete BOOLEAN      NOT NULL DEFAULT FALSE COMMENT '필수 재료 전부 매핑 여부',
    created_at       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (recipe_id),
    UNIQUE KEY uk_recipes_source (source_type, source_key),
    KEY idx_recipes_type_owner (type, owner_id),
    CONSTRAINT fk_recipes_owner  FOREIGN KEY (owner_id)         REFERENCES users (user_id),
    CONSTRAINT fk_recipes_source FOREIGN KEY (source_recipe_id) REFERENCES recipes (recipe_id) ON DELETE SET NULL,
    CONSTRAINT ck_recipes_owner  CHECK (
        (type = 'PUBLIC'   AND owner_id IS NULL) OR
        (type = 'PERSONAL' AND owner_id IS NOT NULL)
    )
) ENGINE=InnoDB;

CREATE TABLE recipe_ingredients (
    recipe_ingredient_id BIGINT       NOT NULL AUTO_INCREMENT,
    recipe_id            BIGINT       NOT NULL,
    line_no              SMALLINT     NOT NULL COMMENT '원문 순서',
    name_raw             VARCHAR(100) NOT NULL COMMENT '원문 재료명',
    amount_text          VARCHAR(50)  NULL COMMENT '100g, 약간 등',
    ingredient_id        BIGINT       NULL COMMENT 'NULL = 미매핑(알레르기 확인 필요)',
    is_required          BOOLEAN      NOT NULL DEFAULT TRUE COMMENT '약간·적당량 등 정성 분량은 FALSE',
    section              VARCHAR(30)  NULL COMMENT '원문 섹션: 주재료, 양념 등',
    PRIMARY KEY (recipe_ingredient_id),
    UNIQUE KEY uk_ri_line (recipe_id, line_no),
    KEY idx_ri_ingredient (ingredient_id),
    CONSTRAINT fk_ri_recipe     FOREIGN KEY (recipe_id)     REFERENCES recipes (recipe_id)         ON DELETE CASCADE,
    CONSTRAINT fk_ri_ingredient FOREIGN KEY (ingredient_id) REFERENCES ingredients (ingredient_id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE recipe_steps (
    step_id     BIGINT       NOT NULL AUTO_INCREMENT,
    recipe_id   BIGINT       NOT NULL,
    step_no     SMALLINT     NOT NULL,
    description TEXT         NOT NULL,
    image_url   VARCHAR(500) NULL,
    PRIMARY KEY (step_id),
    UNIQUE KEY uk_steps_no (recipe_id, step_no),
    CONSTRAINT fk_steps_recipe FOREIGN KEY (recipe_id) REFERENCES recipes (recipe_id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------
-- 4. 챌린지
-- ---------------------------------------------------------
CREATE TABLE challenges (
    challenge_id  BIGINT       NOT NULL AUTO_INCREMENT,
    title         VARCHAR(100) NOT NULL,
    description   TEXT         NULL,
    ingredient_id BIGINT       NULL COMMENT '대상 재료',
    start_date    DATE         NOT NULL,
    end_date      DATE         NOT NULL,
    target_count  INT          NOT NULL,
    image_url     VARCHAR(500) NULL COMMENT '대표 이미지 URL 입력 방식',
    created_by    BIGINT       NOT NULL,
    created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (challenge_id),
    KEY idx_challenges_period (start_date, end_date),
    CONSTRAINT fk_ch_ingredient FOREIGN KEY (ingredient_id) REFERENCES ingredients (ingredient_id) ON DELETE SET NULL,
    CONSTRAINT fk_ch_creator    FOREIGN KEY (created_by)    REFERENCES users (user_id),
    CONSTRAINT ck_ch_period     CHECK (start_date <= end_date),
    CONSTRAINT ck_ch_target     CHECK (target_count > 0)
) ENGINE=InnoDB;

CREATE TABLE challenge_members (
    challenge_id BIGINT   NOT NULL,
    user_id      BIGINT   NOT NULL,
    joined_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (challenge_id, user_id),
    KEY idx_cm_user (user_id),
    CONSTRAINT fk_cm_challenge FOREIGN KEY (challenge_id) REFERENCES challenges (challenge_id) ON DELETE CASCADE,
    CONSTRAINT fk_cm_user      FOREIGN KEY (user_id)      REFERENCES users (user_id)
) ENGINE=InnoDB;

-- ---------------------------------------------------------
-- 5. 커뮤니티
-- ---------------------------------------------------------
CREATE TABLE posts (
    post_id      BIGINT       NOT NULL AUTO_INCREMENT,
    user_id      BIGINT       NOT NULL,
    challenge_id BIGINT       NULL COMMENT '챌린지 인증 후기면 설정, 챌린지 삭제 시 NULL',
    category     ENUM('FREE','REVIEW') NOT NULL DEFAULT 'FREE',
    title        VARCHAR(100) NOT NULL,
    content      TEXT         NOT NULL,
    created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (post_id),
    KEY idx_posts_challenge_user (challenge_id, user_id, created_at),
    KEY idx_posts_category_created (category, created_at),
    CONSTRAINT fk_posts_user      FOREIGN KEY (user_id)      REFERENCES users (user_id),
    CONSTRAINT fk_posts_challenge FOREIGN KEY (challenge_id) REFERENCES challenges (challenge_id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE comments (
    comment_id BIGINT        NOT NULL AUTO_INCREMENT,
    post_id    BIGINT        NOT NULL,
    user_id    BIGINT        NOT NULL,
    content    VARCHAR(1000) NOT NULL,
    created_at DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (comment_id),
    KEY idx_comments_post (post_id, created_at),
    CONSTRAINT fk_comments_post FOREIGN KEY (post_id) REFERENCES posts (post_id) ON DELETE CASCADE,
    CONSTRAINT fk_comments_user FOREIGN KEY (user_id) REFERENCES users (user_id)
) ENGINE=InnoDB;

-- ---------------------------------------------------------
-- 6. 운영: 공공데이터 수집 기록
-- ---------------------------------------------------------
CREATE TABLE import_runs (
    run_id         BIGINT   NOT NULL AUTO_INCREMENT,
    source         ENUM('SEASON','RECIPE','REGION') NOT NULL,
    started_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    finished_at    DATETIME NULL,
    read_count     INT      NOT NULL DEFAULT 0,
    upserted_count INT      NOT NULL DEFAULT 0,
    last_page      INT      NULL COMMENT '마지막으로 DB 반영에 성공한 페이지',
    status         ENUM('RUNNING','SUCCESS','FAILED') NOT NULL DEFAULT 'RUNNING',
    error_message  TEXT     NULL,
    PRIMARY KEY (run_id),
    KEY idx_import_source_started (source, started_at)
) ENGINE=InnoDB;
