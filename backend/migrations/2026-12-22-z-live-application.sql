-- 실시간 공공기관 공고의 지원 상태 (12/22, WT-07).
-- 공공데이터 목록은 마감되면 빠지므로 live_scrap 처럼 처음 남길 때 제목·기관·마감일과 상세 내용(snapshot, JSON)을 서버가 복사해 둔다.
-- 상태·메모·지원일 칸은 application 표와 같다. live_posting_id 는 job_posting 을 가리키지 않는다(FK 없음). 기존 application 표는 바꾸지 않는다.
-- 표 추가만이라 옛 앱으로 돌아가도 문제없다.
CREATE TABLE IF NOT EXISTS live_application (id BIGINT AUTO_INCREMENT PRIMARY KEY, user_id BIGINT NOT NULL, live_posting_id BIGINT NOT NULL, title VARCHAR(255) NOT NULL, company VARCHAR(255) NOT NULL, expires_at DATE NULL, snapshot MEDIUMTEXT NOT NULL, status VARCHAR(20) NOT NULL, memo VARCHAR(500) NULL, applied_at DATETIME NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, UNIQUE (user_id, live_posting_id), FOREIGN KEY (user_id) REFERENCES users(id)) DEFAULT CHARSET=utf8mb4;
