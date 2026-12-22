-- 실시간 공공기관 공고의 관심 공고 (12/22, WT-07).
-- 공공데이터 목록은 마감되면 빠지므로 저장할 때 제목·기관·마감일과 상세 내용(snapshot, JSON)을 복사해 둔다.
-- live_posting_id 는 공공데이터 채용공고 일련번호라 job_posting 을 가리키지 않는다(FK 없음). 기존 scrap 표는 바꾸지 않는다.
-- 표 추가만이라 옛 앱으로 돌아가도 문제없다.
CREATE TABLE IF NOT EXISTS live_scrap (id BIGINT AUTO_INCREMENT PRIMARY KEY, user_id BIGINT NOT NULL, live_posting_id BIGINT NOT NULL, title VARCHAR(255) NOT NULL, company VARCHAR(255) NOT NULL, expires_at DATE NULL, snapshot MEDIUMTEXT NOT NULL, reason VARCHAR(255), note TEXT, saved_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, UNIQUE (user_id, live_posting_id), FOREIGN KEY (user_id) REFERENCES users(id)) DEFAULT CHARSET=utf8mb4;
