-- 메일 요청 기록(횟수 제한)·가입 인증 번호·비밀번호 재설정 링크 (WT-07, 12/22). 번호·링크는 해시만 저장한다.
-- 표 추가만 한다. 빈 DB 는 루트 schema.sql 이 같은 표를 만든다.
CREATE TABLE IF NOT EXISTS mail_request (id BIGINT AUTO_INCREMENT PRIMARY KEY, purpose VARCHAR(20) NOT NULL, email_hash CHAR(64) NOT NULL, client_hash CHAR(64) NOT NULL, created_at DATETIME NOT NULL) DEFAULT CHARSET=utf8mb4;
CREATE INDEX idx_mail_request_email ON mail_request (email_hash, created_at);
CREATE INDEX idx_mail_request_client ON mail_request (client_hash, created_at);
CREATE TABLE IF NOT EXISTS signup_code (id BIGINT AUTO_INCREMENT PRIMARY KEY, email_hash CHAR(64) NOT NULL UNIQUE, code_hash VARCHAR(255) NOT NULL, attempts INT NOT NULL DEFAULT 0, expires_at DATETIME NOT NULL, created_at DATETIME NOT NULL) DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS password_reset_token (id BIGINT AUTO_INCREMENT PRIMARY KEY, user_id BIGINT NOT NULL, token_hash CHAR(64) NOT NULL UNIQUE, expires_at DATETIME NOT NULL, used_at DATETIME NULL, created_at DATETIME NOT NULL, FOREIGN KEY (user_id) REFERENCES users(id)) DEFAULT CHARSET=utf8mb4;
