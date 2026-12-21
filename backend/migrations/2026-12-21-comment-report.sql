-- depends-on: 2026-12-21-comment-replies
-- 댓글·답글 신고. 글 신고(post_report)와 같은 사유 코드(서버 검사, DB CHECK 없음)·선택 메모, 1인 1회. 기록만 하고 숨기지 않는다. (WT-07)
-- 댓글을 지워도 신고 기록은 남기려고 comment_id 에 FK 를 두지 않는다.
-- 여러 번 실행해도 안전하다(IF NOT EXISTS). users 를 가리키는 FK 에 ON DELETE 를 쓰지 않는다(탈퇴해도 users 행이 남는다).
CREATE TABLE IF NOT EXISTS comment_report (id BIGINT AUTO_INCREMENT PRIMARY KEY, comment_id BIGINT NOT NULL, reporter_id BIGINT NOT NULL, reason VARCHAR(30) NOT NULL, memo VARCHAR(500) NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE (comment_id, reporter_id), FOREIGN KEY (reporter_id) REFERENCES users(id)) DEFAULT CHARSET=utf8mb4;
