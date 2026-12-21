-- 댓글 답글(1단계)과 "삭제된 댓글" 표시. (WT-07)
-- parent_id: 원댓글 id(NULL 이면 원댓글). 답글의 답글도 같은 원댓글에 달린다(서버가 원댓글로 바꿔 저장).
-- deleted_at: 답글이 달린 원댓글을 지우면 행을 남기고 이 칸만 채운다(본문·작성자는 응답에서 숨긴다). 답글이 모두 지워지면 행도 지운다.
-- 여러 번 실행해도 안전하다: 칸·제약은 information_schema 로 있는지 보고 없을 때만 ALTER 한다.
SET @add_parent = (SELECT IF(COUNT(*) = 0, 'ALTER TABLE comment ADD COLUMN parent_id BIGINT NULL', 'SELECT 1') FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'comment' AND column_name = 'parent_id');
PREPARE stmt FROM @add_parent;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @add_deleted = (SELECT IF(COUNT(*) = 0, 'ALTER TABLE comment ADD COLUMN deleted_at DATETIME NULL', 'SELECT 1') FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'comment' AND column_name = 'deleted_at');
PREPARE stmt FROM @add_deleted;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @add_fk = (SELECT IF(COUNT(*) = 0, 'ALTER TABLE comment ADD CONSTRAINT fk_comment_parent FOREIGN KEY (parent_id) REFERENCES comment(id)', 'SELECT 1') FROM information_schema.table_constraints WHERE table_schema = DATABASE() AND table_name = 'comment' AND constraint_name = 'fk_comment_parent');
PREPARE stmt FROM @add_fk;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
