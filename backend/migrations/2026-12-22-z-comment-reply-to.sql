-- 답글에 단 답글의 상대 회원. 화면이 본문 앞에 "@닉네임"을 붙인다. (WT-07)
-- 전에 쓴 답글은 누구에게 단 것인지 기록이 없어 NULL 로 둔다(표시 없음).
-- FK 를 두지 않는다: 댓글 INSERT 가 상대 users 행까지 잠가 다른 작업과 교착될 수 있다.
-- 여러 번 실행해도 안전하다.
SET @add_reply_to = (SELECT IF(COUNT(*) = 0, 'ALTER TABLE comment ADD COLUMN reply_to_user_id BIGINT NULL', 'SELECT 1') FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'comment' AND column_name = 'reply_to_user_id');
PREPARE stmt FROM @add_reply_to;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
