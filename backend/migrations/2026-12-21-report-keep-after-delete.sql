-- depends-on: 2026-12-21-comment-report
-- 글·댓글을 지워도 신고 기록을 남긴다(12/21 결정). 신고 표가 글·댓글을 가리키는 FK 를 없앤다. 신고자(users) FK 는 그대로다. (WT-07)
-- 여러 번 실행해도 안전하다: information_schema 로 FK 가 있는지 보고 있을 때만 지운다. UNIQUE(post_id, reporter_id) 인덱스는 남는다.
-- comment_report 는 새로 만들 때 이미 FK 가 없다. 이 파일보다 먼저 옛 모양으로 만든 개발 DB 만 바뀐다.
SET @drop_post_fk = (SELECT IF(COUNT(*) > 0, CONCAT('ALTER TABLE post_report DROP FOREIGN KEY `', MAX(constraint_name), '`'), 'SELECT 1') FROM information_schema.key_column_usage WHERE table_schema = DATABASE() AND table_name = 'post_report' AND column_name = 'post_id' AND referenced_table_name = 'post');
PREPARE stmt FROM @drop_post_fk;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @drop_comment_fk = (SELECT IF(COUNT(*) > 0, CONCAT('ALTER TABLE comment_report DROP FOREIGN KEY `', MAX(constraint_name), '`'), 'SELECT 1') FROM information_schema.key_column_usage WHERE table_schema = DATABASE() AND table_name = 'comment_report' AND column_name = 'comment_id' AND referenced_table_name = 'comment');
PREPARE stmt FROM @drop_comment_fk;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
