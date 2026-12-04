-- JL11 팀 초대·피드백 테이블 4개를 만든다 (12/04 WD-01, 이인지).
-- team, team_member, team_share, peer_feedback 과 peer_feedback 인덱스를 추가한다. 설계: docs/ares-0410/decisions/2026-12-04-JL11-팀-초대-피드백-설계.md
-- 운영 DB 에 한 번만 실행한다. 빈 DB 는 루트 schema.sql 로 이미 만들어지므로 이 파일이 필요 없다.
-- 다시 실행하면 "이미 있는 테이블" 오류가 나므로 멱등하지 않다. 이미 만든 DB 에서는 실행하지 않는다.
CREATE TABLE team (id BIGINT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(30) NOT NULL, invite_code VARCHAR(8) NOT NULL UNIQUE, created_by BIGINT NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (created_by) REFERENCES users(id)) DEFAULT CHARSET=utf8mb4;
CREATE TABLE team_member (team_id BIGINT NOT NULL, user_id BIGINT NOT NULL UNIQUE, joined_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (team_id, user_id), FOREIGN KEY (team_id) REFERENCES team(id), FOREIGN KEY (user_id) REFERENCES users(id)) DEFAULT CHARSET=utf8mb4;
CREATE TABLE team_share (team_id BIGINT NOT NULL, experience_id BIGINT NOT NULL, shared_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (team_id, experience_id), FOREIGN KEY (team_id) REFERENCES team(id), FOREIGN KEY (experience_id) REFERENCES experience(id)) DEFAULT CHARSET=utf8mb4;
CREATE TABLE peer_feedback (id BIGINT AUTO_INCREMENT PRIMARY KEY, experience_id BIGINT NOT NULL, team_id BIGINT NOT NULL, author_id BIGINT NOT NULL, body VARCHAR(500) NOT NULL, adopted BOOLEAN NOT NULL DEFAULT FALSE, experience_revision INT NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, adopted_at DATETIME, FOREIGN KEY (experience_id) REFERENCES experience(id), FOREIGN KEY (team_id) REFERENCES team(id), FOREIGN KEY (author_id) REFERENCES users(id)) DEFAULT CHARSET=utf8mb4;
CREATE INDEX idx_peer_feedback_experience ON peer_feedback (experience_id);
