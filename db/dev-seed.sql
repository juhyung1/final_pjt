-- =========================================================
-- 개발·검산용 시드 (실제 공공데이터 아님)
-- 계획서 4장 '검산용 시드'와 같은 ID를 사용한다.
-- 실제 데이터는 seed-data.sql (data/scripts/build_seed_sql.py로 생성)로 적재한다.
-- 두 파일은 같은 DB에 함께 넣지 않는다: 검산은 schema → dev-seed, 실사용은 schema → dev-users → seed-data.
-- =========================================================
USE jecheol;

-- 계정 (개발용 비밀번호: admin = dev-admin-1234, member1·member2 = dev-member-1234)
INSERT INTO users (user_id, login_id, password_hash, name, nickname, role) VALUES
 (1, 'admin',   '$2a$10$/qXUv2JxYc.vRFPFoUR0yOOSFGU3u1jbvRaVVd5qBUF/zra1TQeyO', '운영자', '제철한상', 'ADMIN'),
 (2, 'member1', '$2a$10$AOfqaSNHWdTtrdTBCHtqVuZe1wmHYMMaYWDyyr7IzZfmUmYysj7tS', '회원일', '연근러버', 'MEMBER'),
 (3, 'member2', '$2a$10$AOfqaSNHWdTtrdTBCHtqVuZe1wmHYMMaYWDyyr7IzZfmUmYysj7tS', '회원이', '두부장인', 'MEMBER');

-- 알레르기 (지원 목록은 미결정. 검산용 1건만)
INSERT INTO allergens (allergen_id, code, name, display_order) VALUES (1, 'EGG', '알류(달걀)', 1);

-- 재료 (계획서 검산 ID: 연근 10, 달걀 20)
INSERT INTO ingredients (ingredient_id, name, category, allergen_review) VALUES
 (10, '연근',   '채소', 'REVIEWED'),
 (20, '달걀',   '축산', 'REVIEWED'),
 (30, '간장',   '양념', 'UNREVIEWED'),
 (31, '설탕',   '양념', 'REVIEWED'),
 (32, '밀가루', '곡물', 'UNREVIEWED'),
 (40, '두부',   '가공', 'UNREVIEWED'),
 (50, '예시 겨울 재료', '채소', 'REVIEWED');
INSERT INTO ingredient_aliases (ingredient_id, alias) VALUES (20, '계란');
INSERT INTO ingredient_allergens (ingredient_id, allergen_id, evidence) VALUES (20, 1, '개발용 시드');

-- 월 (연근 11·12월, 예시 겨울 재료 12월만, 두부는 제철 재료 아님)
-- AI 검산: "11월 재료 + 두부" → 201만 해당 (202는 두부 없음, 203은 11월 재료 없음)
INSERT INTO ingredient_months (ingredient_id, month, source_url) VALUES
 (10, 11, 'https://example.org/month/10'),
 (10, 12, 'https://example.org/month/10'),
 (50, 12, 'https://example.org/month/50');

-- 지역 (가상 좌표 — 실제 적재 시 SGIS 중심점 사용)
INSERT INTO regions (region_id, adm_code, sido_name, sigungu_name, latitude, longitude, coord_source) VALUES
 (1, '9999000001', '예시도', '예시 지역 가', 35.0000000, 127.0000000, '개발용 가상 좌표'),
 (2, '9999000002', '예시도', '예시 지역 나', 36.0000000, 128.0000000, '개발용 가상 좌표');
INSERT INTO ingredient_regions (ingredient_id, region_id, source_url, base_year) VALUES
 (10, 1, 'https://example.org/area/1', 2025),
 (10, 2, 'https://example.org/area/2', 2025);

-- 레시피 101·102 (기본 추천 검산), 201~203 (AI 검산)
INSERT INTO recipes (recipe_id, type, title, mapping_complete) VALUES
 (101, 'PUBLIC', '예시 연근조림', TRUE),
 (102, 'PUBLIC', '예시 연근전',   TRUE),
 (201, 'PUBLIC', '예시 연근두부부침', TRUE),
 (202, 'PUBLIC', '예시 연근볶음', TRUE),
 (203, 'PUBLIC', '예시 겨울두부국', TRUE);
INSERT INTO recipe_ingredients (recipe_id, line_no, name_raw, amount_text, ingredient_id, is_required) VALUES
 (101, 1, '연근', '200g', 10, TRUE), (101, 2, '간장', '2큰술', 30, TRUE), (101, 3, '설탕', '1큰술', 31, TRUE),
 (102, 1, '연근', '150g', 10, TRUE), (102, 2, '달걀', '1개', 20, TRUE),   (102, 3, '밀가루', '3큰술', 32, TRUE),
 (201, 1, '연근', '100g', 10, TRUE), (201, 2, '두부', '1/2모', 40, TRUE),
 (202, 1, '연근', '150g', 10, TRUE),
 (203, 1, '예시 겨울 재료', '100g', 50, TRUE), (203, 2, '두부', '1/2모', 40, TRUE);
INSERT INTO recipe_steps (recipe_id, step_no, description) VALUES
 (101, 1, '연근을 썰어 간장과 설탕으로 조린다.'),
 (102, 1, '연근을 얇게 썰어 반죽을 입혀 부친다.'),
 (201, 1, '연근과 두부를 부친다.'),
 (202, 1, '연근을 볶는다.'),
 (203, 1, '재료를 넣고 끓인다.');
