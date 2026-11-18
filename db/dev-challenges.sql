-- =========================================================
-- 개발용 예시 챌린지 (실사용 DB: schema → dev-users → seed-data 다음에 실행)
-- 운영자(admin, user_id 1)가 만든 것으로 넣는다. 재료는 이름으로 찾는다.
-- 날짜는 2026-11 ~ 2027-01 기준이라 시연 시점에 맞게 고쳐 쓴다.
-- 다시 넣을 때: DELETE FROM challenges WHERE title LIKE '[예시]%';
-- =========================================================
USE jecheol;

INSERT INTO challenges (title, description, ingredient_id, start_date, end_date, target_count, image_url, created_by)
SELECT '[예시] 11월 연근 요리 2일 인증',
       '제철 연근으로 요리하고 이틀 동안 후기를 남겨 보세요. 같은 날 여러 번 올려도 하루로 셉니다.',
       (SELECT ingredient_id FROM ingredients WHERE name = '연근'),
       '2026-11-01', '2026-11-30', 2, NULL, 1
UNION ALL
SELECT '[예시] 겨울 제철 한 상 3일',
       '12월 제철 재료로 차린 한 상을 사흘 동안 인증해 보세요.',
       NULL,
       '2026-12-01', '2026-12-31', 3, NULL, 1
UNION ALL
SELECT '[예시] 10월 고구마 첫 요리',
       '10월에 끝난 챌린지 예시입니다.',
       (SELECT ingredient_id FROM ingredients WHERE name = '고구마'),
       '2026-10-01', '2026-10-31', 1, NULL, 1;
