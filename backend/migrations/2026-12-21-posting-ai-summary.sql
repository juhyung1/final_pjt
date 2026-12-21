-- 공고 AI 3줄 요약 저장 (12/21, WT-07). 운영자가 일괄 생성하면 채우고, 없으면 NULL(상세는 요약 없이 원문만 보여 준다).
-- 칸 추가만이라 옛 앱으로 돌아가도 문제없다. 여러 번 실행해도 안전하다(칸이 없을 때만 ALTER).
SET @add_ai_summary = (SELECT IF(COUNT(*) = 0, 'ALTER TABLE job_posting ADD COLUMN ai_summary TEXT NULL', 'SELECT 1') FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'job_posting' AND column_name = 'ai_summary');
PREPARE stmt FROM @add_ai_summary;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @add_ai_summary_at = (SELECT IF(COUNT(*) = 0, 'ALTER TABLE job_posting ADD COLUMN ai_summary_at DATETIME NULL', 'SELECT 1') FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'job_posting' AND column_name = 'ai_summary_at');
PREPARE stmt FROM @add_ai_summary_at;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
-- 요약 생성에 실패한 시각. 있으면 일괄 생성이 이 공고를 뒤로 미뤄 다른 공고부터 처리한다(같은 공고만 반복해 막히지 않게). 성공하거나 본문이 바뀌면 NULL.
SET @add_ai_summary_failed_at = (SELECT IF(COUNT(*) = 0, 'ALTER TABLE job_posting ADD COLUMN ai_summary_failed_at DATETIME NULL', 'SELECT 1') FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'job_posting' AND column_name = 'ai_summary_failed_at');
PREPARE stmt FROM @add_ai_summary_failed_at;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
