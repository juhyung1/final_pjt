-- NF1303 p95 측정용 예시 데이터 1,000건 (WT-03). 로컬·측정 전용 DB에서만 쓴다. 운영 DB에는 넣지 않는다.
-- 지우기: data/perf/nf1303-cleanup.sql
--
-- 표지(marker): 아래 값으로 이 시드가 만든 행만 골라 지운다.
--   job_posting.provider = 'NF1303_PERF'  (external_id = 'perf-0001' ~ 'perf-1000')
--   skill.name           LIKE 'NF1303-%'
--   post.title           LIKE '[NF1303]%'  /  comment.body LIKE '[NF1303]%'
--   experience.task      LIKE '[NF1303]%'  (측정 계정 소유)
--   측정 계정            users.login_id = @perf_login_id (기본 'nf1303_perf@example.com', 반드시 'nf1303_' 로 시작)
--
-- 순서: 백엔드를 띄운다 -> python data/perf/nf1303_p95.py setup (측정 계정 만들기) -> 이 파일 -> python data/perf/nf1303_p95.py
-- 측정 계정이 없으면 post·experience 는 0건으로 들어간다(마지막 요약에서 확인).
-- 여러 번 실행해도 중복되지 않는다. (공고 UNIQUE(provider, external_id), 나머지는 NOT EXISTS 로 확인)
-- 계정 이름을 바꾸려면:  mysql ... -e "SET @perf_login_id='nf1303_x'; SOURCE data/perf/nf1303-seed.sql"
--
-- 열 이름은 루트 schema.sql 과 같다. schema.sql 은 바꾸지 않는다.

SET NAMES utf8mb4;
SET SESSION cte_max_recursion_depth = 2000;
SET @perf_login_id = COALESCE(@perf_login_id, 'nf1303_perf@example.com');
SET @perf_user_id = (SELECT id FROM users WHERE login_id = @perf_login_id AND @perf_login_id LIKE 'nf1303\_%');

-- 1..1000 숫자표 (세션 안에서만 보이는 임시 표)
DROP TEMPORARY TABLE IF EXISTS nf1303_n;
CREATE TEMPORARY TABLE nf1303_n (n INT NOT NULL PRIMARY KEY);
INSERT INTO nf1303_n (n)
WITH RECURSIVE seq (n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM seq WHERE n < 1000)
SELECT n FROM seq;

-- 직무·역량을 0부터 번호 매겨 돌려 쓴다. (사전 시드 job_role 4건, competency 25건을 그대로 쓴다)
DROP TEMPORARY TABLE IF EXISTS nf1303_role;
CREATE TEMPORARY TABLE nf1303_role AS SELECT id, ROW_NUMBER() OVER (ORDER BY id) - 1 AS rn FROM job_role;
DROP TEMPORARY TABLE IF EXISTS nf1303_comp;
CREATE TEMPORARY TABLE nf1303_comp AS SELECT id, ROW_NUMBER() OVER (ORDER BY id) - 1 AS rn FROM competency;
-- 임시 표는 한 쿼리에서 두 번 참조할 수 없어(오류 1137) 개수는 변수에 담아 쓴다.
SET @n_role = (SELECT COUNT(*) FROM job_role);
SET @n_comp = (SELECT COUNT(*) FROM competency);

-- 1) 기술 20건 (공고 요구 역량·기술 필터용)
INSERT IGNORE INTO skill (competency_id, name)
SELECT c.id, CONCAT('NF1303-Skill-', LPAD(s.n, 2, '0'))
FROM nf1303_n s
JOIN nf1303_comp c ON c.rn = MOD(s.n, @n_comp)
WHERE s.n <= 20;

-- 2) 공고 1,000건. 마감일은 대부분 앞으로, 10% 는 마감일 없음, 5% 는 이미 마감.
INSERT IGNORE INTO job_posting
  (provider, external_id, title, company, job_role_id, career_condition, source_url, ncs_codes,
   published_at, expires_at, collected_at, content_hash, eval_split, registered_by, body)
SELECT 'NF1303_PERF',
       CONCAT('perf-', LPAD(s.n, 4, '0')),
       CONCAT(ELT(MOD(s.n, 8) + 1, 'Backend', 'Frontend', 'Data', 'QA', 'Java', 'Python', 'Cloud', 'Platform'),
              ' Engineer ', s.n),
       CONCAT(ELT(MOD(s.n, 10) + 1, '가나다랩', '라마바소프트', '사아자시스템즈', '차카타테크', '파하컴퍼니',
                  '알파웍스', '베타솔루션', '감마테크', '델타서비스', '엡실론랩'), ' ', MOD(s.n, 37)),
       r.id,
       ELT(MOD(s.n, 3) + 1, 'NEWCOMER', 'EXPERIENCED', 'ANY'),
       CONCAT('https://example.invalid/nf1303/', s.n),
       NULL,
       DATE_SUB(CURDATE(), INTERVAL MOD(s.n, 60) DAY),
       CASE WHEN MOD(s.n, 10) = 0 THEN NULL
            WHEN MOD(s.n, 20) = 1 THEN DATE_SUB(CURDATE(), INTERVAL 10 DAY)
            ELSE DATE_ADD(CURDATE(), INTERVAL 7 + MOD(s.n, 120) DAY) END,
       NOW(),
       CONCAT('nf1303-', s.n),
       'NONE',
       NULL,
       REPEAT(CONCAT('NF1303 예시 공고 ', s.n, ' 본문. 자격 요건과 우대 사항, 담당 업무를 길게 적는다. '), 25)
FROM nf1303_n s
JOIN nf1303_role r ON r.rn = MOD(s.n, @n_role);

-- 3) 공고마다 요구 기술 3개(필수 2 + 우대 1). 확정된 요구(APPROVED)라서 검색 조건에 걸린다.
INSERT INTO posting_requirement
  (posting_id, competency_id, skill_id, requirement_type, quote, quote_start, quote_end, extracted_by, review_status)
SELECT jp.id, NULL, sk.id, IF(k.k < 2, 'REQUIRED', 'PREFERRED'),
       'NF1303 예시 인용 문장', 1, 10, 'AI', 'APPROVED'
FROM job_posting jp
JOIN (SELECT 0 AS k UNION ALL SELECT 1 UNION ALL SELECT 2) k
JOIN skill sk ON sk.name = CONCAT('NF1303-Skill-', LPAD(1 + MOD(CAST(SUBSTRING(jp.external_id, 6) AS UNSIGNED) + k.k * 7, 20), 2, '0'))
WHERE jp.provider = 'NF1303_PERF'
  AND NOT EXISTS (SELECT 1 FROM posting_requirement x WHERE x.posting_id = jp.id);

-- 4) 게시글 1,000건 (측정 계정이 작성, 전부 PUBLIC). REVIEW 는 job_role_id 필수라 전부 직무를 넣는다.
INSERT INTO post (author_id, board_type, job_role_id, experiment_id, title, body, anonymous, visibility, created_at)
SELECT @perf_user_id,
       ELT(MOD(s.n, 3) + 1, 'REVIEW', 'MENTOR_QA', 'FREE'),
       r.id, NULL,
       CONCAT('[NF1303] ', ELT(MOD(s.n, 5) + 1, '면접 후기', 'Spring 질문', '포트폴리오 리뷰', '학습 기록', '자유 잡담'), ' ', s.n),
       REPEAT(CONCAT('NF1303 예시 게시글 ', s.n, ' 본문이다. 경험과 질문을 적는다. '), 8),
       FALSE, 'PUBLIC',
       DATE_SUB(NOW(), INTERVAL s.n MINUTE)
FROM nf1303_n s
JOIN nf1303_role r ON r.rn = MOD(s.n, @n_role)
WHERE @perf_user_id IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM post p WHERE p.author_id = @perf_user_id
                  AND p.title = CONCAT('[NF1303] ', ELT(MOD(s.n, 5) + 1, '면접 후기', 'Spring 질문', '포트폴리오 리뷰', '학습 기록', '자유 잡담'), ' ', s.n));

-- 5) 댓글: 표지가 붙은 게시글 중 앞의 500건에 하나씩 (목록이 글마다 댓글 수를 세므로 넣는다)
INSERT INTO comment (post_id, author_id, body)
SELECT p.id, @perf_user_id, '[NF1303] 예시 댓글'
FROM post p
WHERE p.author_id = @perf_user_id AND p.title LIKE '[NF1303]%'
  AND p.id <= (SELECT MIN(id) + 499 FROM post WHERE author_id = @perf_user_id AND title LIKE '[NF1303]%')
  AND NOT EXISTS (SELECT 1 FROM comment c WHERE c.post_id = p.id AND c.body LIKE '[NF1303]%');

-- 6) 경험 1,000건 (측정 계정 한 명이 가진다. 한 사람에게 몰려 있어 목록 API 에는 불리한 쪽이다)
INSERT INTO experience (user_id, done_date, type, task, output_link)
SELECT @perf_user_id,
       DATE_SUB(CURDATE(), INTERVAL s.n DAY),
       ELT(MOD(s.n, 4) + 1, 'CLASS', 'ASSIGNMENT', 'PROJECT', 'SELF'),
       CONCAT('[NF1303] 예시 경험 ', LPAD(s.n, 4, '0')),
       NULL
FROM nf1303_n s
WHERE @perf_user_id IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM experience e WHERE e.user_id = @perf_user_id
                  AND e.task = CONCAT('[NF1303] 예시 경험 ', LPAD(s.n, 4, '0')));

-- 7) 경험마다 역량 태그 1~2개 (id 가 짝수면 2개)
INSERT IGNORE INTO experience_competency (experience_id, competency_id, level)
SELECT e.id, c.id, 1 + MOD(e.id, 2)
FROM experience e
JOIN nf1303_comp c ON c.rn = MOD(e.id, @n_comp)
WHERE e.user_id = @perf_user_id AND e.task LIKE '[NF1303]%';
INSERT IGNORE INTO experience_competency (experience_id, competency_id, level)
SELECT e.id, c.id, 1
FROM experience e
JOIN nf1303_comp c ON c.rn = MOD(e.id + 5, @n_comp)
WHERE e.user_id = @perf_user_id AND e.task LIKE '[NF1303]%' AND MOD(e.id, 2) = 0;

DROP TEMPORARY TABLE IF EXISTS nf1303_n;
DROP TEMPORARY TABLE IF EXISTS nf1303_role;
DROP TEMPORARY TABLE IF EXISTS nf1303_comp;

-- 요약: 공고·게시글·경험이 각 1,000 이어야 한다. 0 이면 측정 계정을 먼저 만들었는지 본다.
SELECT 'job_posting' AS tbl, COUNT(*) AS n FROM job_posting WHERE provider = 'NF1303_PERF'
UNION ALL SELECT 'posting_requirement', COUNT(*) FROM posting_requirement pr JOIN job_posting jp ON jp.id = pr.posting_id WHERE jp.provider = 'NF1303_PERF'
UNION ALL SELECT 'skill', COUNT(*) FROM skill WHERE name LIKE 'NF1303-%'
UNION ALL SELECT 'post', COUNT(*) FROM post WHERE title LIKE '[NF1303]%'
UNION ALL SELECT 'comment', COUNT(*) FROM comment WHERE body LIKE '[NF1303]%'
UNION ALL SELECT 'experience', COUNT(*) FROM experience WHERE task LIKE '[NF1303]%'
UNION ALL SELECT 'experience_competency', COUNT(*) FROM experience_competency ec JOIN experience e ON e.id = ec.experience_id WHERE e.task LIKE '[NF1303]%';
