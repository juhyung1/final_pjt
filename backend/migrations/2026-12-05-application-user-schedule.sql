-- JL19 지원 상태 application, JL20 내 일정 user_schedule 테이블 2개를 만든다 (12/05 WD-03, 유예린).
-- application 은 (user_id, posting_id) 유일, user_schedule 은 (user_id, schedule_date)·(schedule_date) 인덱스 2개를 둔다. status·type 값 목록은 서버가 검사한다(DB CHECK 없음). 설계: docs/직무실험실_ERD_초안_v1.3.md ⑧
-- 운영 DB 에 한 번만 실행한다. 빈 DB 는 루트 schema.sql 로 이미 만들어지므로 이 파일이 필요 없다.
-- 다시 실행하면 "이미 있는 테이블" 오류가 나므로 멱등하지 않다. 이미 만든 DB 에서는 실행하지 않는다.
CREATE TABLE application (id BIGINT AUTO_INCREMENT PRIMARY KEY, user_id BIGINT NOT NULL, posting_id BIGINT NOT NULL, status VARCHAR(20) NOT NULL, memo VARCHAR(500) NULL, applied_at DATETIME NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, UNIQUE (user_id, posting_id), FOREIGN KEY (user_id) REFERENCES users(id), FOREIGN KEY (posting_id) REFERENCES job_posting(id)) DEFAULT CHARSET=utf8mb4;
CREATE TABLE user_schedule (id BIGINT AUTO_INCREMENT PRIMARY KEY, user_id BIGINT NOT NULL, posting_id BIGINT NULL, type VARCHAR(20) NOT NULL, title VARCHAR(100) NOT NULL, schedule_date DATE NOT NULL, schedule_time TIME NULL, memo VARCHAR(500) NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, FOREIGN KEY (user_id) REFERENCES users(id), FOREIGN KEY (posting_id) REFERENCES job_posting(id)) DEFAULT CHARSET=utf8mb4;
CREATE INDEX idx_user_schedule_user_date ON user_schedule (user_id, schedule_date);
CREATE INDEX idx_user_schedule_date ON user_schedule (schedule_date);
