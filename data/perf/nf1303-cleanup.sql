-- NF1303 p95 측정용 예시 데이터 삭제 (nf1303-seed.sql 이 만든 표지 행만 지운다). 외래 키 순서대로 지운다.
-- 계정 이름을 바꿨다면: mysql ... -e "SET @perf_login_id='nf1303_x'; SOURCE data/perf/nf1303-cleanup.sql"
SET NAMES utf8mb4;
SET @perf_login_id = COALESCE(@perf_login_id, 'nf1303_perf@example.com');
SET @perf_user_id = (SELECT id FROM users WHERE login_id = @perf_login_id AND @perf_login_id LIKE 'nf1303\_%');

DELETE FROM comment WHERE body LIKE '[NF1303]%';
DELETE FROM comment WHERE post_id IN (SELECT id FROM post WHERE title LIKE '[NF1303]%');
DELETE FROM post WHERE title LIKE '[NF1303]%';

-- 선택한 계정의 경험에 붙은 역량 태그만 지운다(경험 삭제와 같은 조건). 다른 측정 계정의 경험은 태그까지 그대로 둔다.
DELETE ec FROM experience_competency ec JOIN experience e ON e.id = ec.experience_id
WHERE e.task LIKE '[NF1303]%' AND e.user_id = @perf_user_id;
DELETE FROM experience WHERE task LIKE '[NF1303]%' AND user_id = @perf_user_id;

DELETE pr FROM posting_requirement pr JOIN job_posting jp ON jp.id = pr.posting_id WHERE jp.provider = 'NF1303_PERF';
DELETE FROM job_posting WHERE provider = 'NF1303_PERF';
DELETE FROM skill WHERE name LIKE 'NF1303-%';

-- 측정 계정: 'nf1303_' 로 시작하는 계정만 지운다(실제 회원 보호). 다른 기록이 남아 있으면 외래 키 오류가 난다.
DELETE FROM user_interest_role WHERE user_id = @perf_user_id;
DELETE FROM user_profile WHERE user_id = @perf_user_id;
DELETE FROM users WHERE id = @perf_user_id;

SELECT 'job_posting' AS tbl, COUNT(*) AS remain FROM job_posting WHERE provider = 'NF1303_PERF'
UNION ALL SELECT 'skill', COUNT(*) FROM skill WHERE name LIKE 'NF1303-%'
UNION ALL SELECT 'post', COUNT(*) FROM post WHERE title LIKE '[NF1303]%'
UNION ALL SELECT 'experience', COUNT(*) FROM experience WHERE task LIKE '[NF1303]%'
UNION ALL SELECT 'users', COUNT(*) FROM users WHERE login_id LIKE 'nf1303\_%';
