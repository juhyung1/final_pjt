-- 기존 DB에 회원 인증 테이블을 추가한다. 이미 존재하면 구조를 먼저 확인한다.
CREATE TABLE app_user (
  id BIGINT NOT NULL AUTO_INCREMENT,
  login_id VARCHAR(50) NOT NULL,
  password_hash VARCHAR(100) NOT NULL,
  name VARCHAR(50) NOT NULL,
  nickname VARCHAR(50) NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'USER',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT uk_app_user_login_id UNIQUE (login_id),
  CONSTRAINT ck_app_user_role CHECK (role IN ('USER', 'MENTOR', 'ADMIN'))
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;
