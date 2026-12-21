-- 구글 로그인(12/21): 한 회원이 GitHub 연결과 구글 로그인을 함께 가질 수 있게 UNIQUE(user_id) 를 UNIQUE(user_id, provider) 로 바꾼다. (WT-07)
-- 순서: 새 묶음 인덱스를 먼저 만든다(user_id 가 맨 앞이라 FK 가 이 인덱스를 쓴다) → 옛 단일 인덱스(이름 user_id, 칸 정의의 UNIQUE)를 지운다.
-- 여러 번 실행해도 안전하다: information_schema.statistics 로 인덱스가 있는지 보고 필요할 때만 ALTER 한다.
SET @add_uq = (SELECT IF(COUNT(*) = 0, 'ALTER TABLE oauth_account ADD CONSTRAINT uq_oauth_user_provider UNIQUE (user_id, provider)', 'SELECT 1') FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'oauth_account' AND index_name = 'uq_oauth_user_provider');
PREPARE stmt FROM @add_uq;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @drop_old = (SELECT IF(COUNT(*) > 0, 'ALTER TABLE oauth_account DROP INDEX user_id', 'SELECT 1') FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'oauth_account' AND index_name = 'user_id' AND non_unique = 0);
PREPARE stmt FROM @drop_old;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
