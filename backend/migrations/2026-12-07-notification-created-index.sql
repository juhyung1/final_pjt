-- 90일 지난 알림 삭제 (12/07 WD-01, 이인지). 삭제 쿼리가 created_at 만으로 범위를 찾으므로 created_at 인덱스를 더한다.
-- 기존 idx_notification_user_created (user_id, created_at) 는 user_id 조건 없이는 created_at 범위 검색에 쓰이지 않는다.
-- 운영 DB 에 한 번만 실행한다. 빈 DB 는 루트 schema.sql 로 이미 만들어지므로 이 파일이 필요 없다.
-- 다시 실행하면 "이미 있는 인덱스" 오류가 나므로 멱등하지 않다. 이미 만든 DB 에서는 실행하지 않는다.
CREATE INDEX idx_notification_created ON notification (created_at);
