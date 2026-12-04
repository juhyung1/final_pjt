-- 알림 notification 테이블과 인덱스 2개를 만든다 (12/04 WD-01, 이인지).
-- 받는 사람 user_id, 알림 종류 type, 대상 target_type·target_id, 행위자 actor_id, 중복 방지 dedupe_key 를 둔다. 설계: docs/inji0212/changes/2026-12-04-WD-01-알림-기반.md
-- 운영 DB 에 한 번만 실행한다. 빈 DB 는 루트 schema.sql 로 이미 만들어지므로 이 파일이 필요 없다.
-- 다시 실행하면 "이미 있는 테이블" 오류가 나므로 멱등하지 않다. 이미 만든 DB 에서는 실행하지 않는다.
CREATE TABLE notification (id BIGINT AUTO_INCREMENT PRIMARY KEY, user_id BIGINT NOT NULL, type VARCHAR(30) NOT NULL, target_type VARCHAR(20) NOT NULL, target_id BIGINT NOT NULL, actor_id BIGINT NULL, message VARCHAR(255) NOT NULL, read_at DATETIME NULL, dedupe_key VARCHAR(100) NULL UNIQUE, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (user_id) REFERENCES users(id), FOREIGN KEY (actor_id) REFERENCES users(id)) DEFAULT CHARSET=utf8mb4;
CREATE INDEX idx_notification_user_created ON notification (user_id, created_at);
CREATE INDEX idx_notification_user_read ON notification (user_id, read_at);
