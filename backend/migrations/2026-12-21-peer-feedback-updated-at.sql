-- 피드백 수정 (12/21 QA, WT-07): 작성자가 글을 고친 시각. 고친 적 없으면 NULL 이고, 화면은 값이 있으면 "(수정됨)"을 붙인다.
-- 설계: docs/juhyung1/changes/2026-12-21-피드백-수정.md
-- 여러 번 실행해도 안전하다: 칸이 있는지 information_schema 로 보고 없을 때만 ALTER 한다(MySQL 은 ADD COLUMN IF NOT EXISTS 를 지원하지 않는다).
SET @add_feedback_updated_at = (SELECT IF(COUNT(*) = 0, 'ALTER TABLE peer_feedback ADD COLUMN updated_at DATETIME NULL', 'SELECT 1') FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'peer_feedback' AND column_name = 'updated_at');
PREPARE stmt FROM @add_feedback_updated_at;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
