-- depends-on: 2026-12-21-report-keep-after-delete
-- 글·댓글이 지워져도 신고당한 사람이 누구인지 남긴다(12/21 결정). 신고할 때 글쓴이를 함께 적는다. (WT-07)
-- 이미 있던 신고는 글·댓글이 아직 있으면 글쓴이를 채운다. 여러 번 실행해도 안전하다: 칸은 없을 때만 더한다.
-- FK 는 두지 않는다: 신고 INSERT 가 글을 잠근 채 글쓴이 users 행을 잠그면 댓글 작성(users → post 순서)과 교착될 수 있다.
SET @ddl = (SELECT IF(COUNT(*) = 0, 'ALTER TABLE post_report ADD COLUMN target_author_id BIGINT NULL', 'SELECT 1') FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'post_report' AND column_name = 'target_author_id');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
UPDATE post_report r JOIN post s ON s.id = r.post_id SET r.target_author_id = s.author_id WHERE r.target_author_id IS NULL;
SET @ddl = (SELECT IF(COUNT(*) = 0, 'ALTER TABLE comment_report ADD COLUMN target_author_id BIGINT NULL', 'SELECT 1') FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'comment_report' AND column_name = 'target_author_id');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
UPDATE comment_report r JOIN comment s ON s.id = r.comment_id SET r.target_author_id = s.author_id WHERE r.target_author_id IS NULL;
