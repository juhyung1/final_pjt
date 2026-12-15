-- 커뮤니티 글 참여 기능: 조회수(post.view_count), 좋아요(post_like), 글 스크랩(post_scrap), 글 신고(post_report). (WT-07)
-- 설계: docs/inji0212/changes/2026-12-15-커뮤니티-조회수-좋아요-스크랩-신고.md
-- 여러 번 실행해도 안전하다: 표는 IF NOT EXISTS, 칸은 information_schema 로 있는지 보고 없을 때만 ALTER 한다
-- (MySQL 은 ADD COLUMN IF NOT EXISTS 를 지원하지 않는다). 값 목록(신고 사유)은 DB CHECK 없이 서버가 검사한다.
-- users 를 가리키는 FK 에 ON DELETE 를 쓰지 않는다(기존 표와 같음). 탈퇴해도 users 행이 남으므로(status='WITHDRAWN') 삭제 충돌이 없다.
SET @add_view_count = (SELECT IF(COUNT(*) = 0, 'ALTER TABLE post ADD COLUMN view_count INT NOT NULL DEFAULT 0', 'SELECT 1') FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'post' AND column_name = 'view_count');
PREPARE stmt FROM @add_view_count;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
CREATE TABLE IF NOT EXISTS post_like (post_id BIGINT NOT NULL, user_id BIGINT NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (post_id, user_id), FOREIGN KEY (post_id) REFERENCES post(id), FOREIGN KEY (user_id) REFERENCES users(id)) DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS post_scrap (post_id BIGINT NOT NULL, user_id BIGINT NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (post_id, user_id), FOREIGN KEY (post_id) REFERENCES post(id), FOREIGN KEY (user_id) REFERENCES users(id)) DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS post_report (id BIGINT AUTO_INCREMENT PRIMARY KEY, post_id BIGINT NOT NULL, reporter_id BIGINT NOT NULL, reason VARCHAR(30) NOT NULL, memo VARCHAR(500) NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE (post_id, reporter_id), FOREIGN KEY (post_id) REFERENCES post(id), FOREIGN KEY (reporter_id) REFERENCES users(id)) DEFAULT CHARSET=utf8mb4;
