-- B1 경험→역량 추천 (12/07 WD-01, 이인지). ai_job 에 대상 경험 칸 experience_id 와 인덱스를 더하고, 추천을 저장하는 skill_tag_suggestion 테이블을 만든다.
-- 값 목록(decision, suggested_level)은 DB CHECK 없이 서버가 검사한다. 설계: docs/inji0212/changes/2026-12-07-WD-01-역량-추천.md
-- 운영 DB 에 한 번만 실행한다. 빈 DB 는 루트 schema.sql 로 이미 만들어지므로 이 파일이 필요 없다.
-- 다시 실행하면 "이미 있는 칸/테이블" 오류가 나므로 멱등하지 않다. 이미 만든 DB 에서는 실행하지 않는다.
ALTER TABLE ai_job ADD COLUMN experience_id BIGINT NULL AFTER posting_id;
CREATE INDEX idx_ai_job_experience ON ai_job (experience_id);
CREATE TABLE skill_tag_suggestion (id BIGINT AUTO_INCREMENT PRIMARY KEY, experience_id BIGINT NOT NULL, ai_job_id BIGINT NOT NULL, competency_id BIGINT NOT NULL, experience_revision INT NOT NULL, suggestion_rank INT NOT NULL, suggested_level INT NOT NULL, reason VARCHAR(200) NULL, decision VARCHAR(10) NOT NULL DEFAULT 'PENDING', decided_at DATETIME NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE (ai_job_id, competency_id), FOREIGN KEY (experience_id) REFERENCES experience(id), FOREIGN KEY (ai_job_id) REFERENCES ai_job(id), FOREIGN KEY (competency_id) REFERENCES competency(id)) DEFAULT CHARSET=utf8mb4;
CREATE INDEX idx_skill_tag_suggestion_experience ON skill_tag_suggestion (experience_id);
