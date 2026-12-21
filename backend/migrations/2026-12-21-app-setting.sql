-- 운영자가 바꾸는 설정 표 app_setting (12/14). 지금은 AI 챗봇 스위치(assistant.enabled) 하나만 쓴다.
-- 행을 넣지 않는다: 행이 없으면 서버가 OFF 로 보므로 운영자가 화면에서 켜기 전까지 챗봇은 "준비 중"이다.
-- IF NOT EXISTS 라서 다시 실행해도 안전하다. 빈 DB 는 루트 schema.sql 이 같은 표를 만든다.
CREATE TABLE IF NOT EXISTS app_setting (setting_key VARCHAR(50) PRIMARY KEY, setting_value VARCHAR(255) NOT NULL, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, updated_by BIGINT NULL) DEFAULT CHARSET=utf8mb4;
