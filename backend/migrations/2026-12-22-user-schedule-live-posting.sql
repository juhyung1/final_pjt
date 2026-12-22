-- 일정이 실시간 공공기관 공고를 가리키는 칸 (12/22, WT-07).
-- posting_id(등록 공고)와 같은 자리다. 실시간 공고는 job_posting 에 없어 FK 를 두지 않는다. 기존 행은 모두 NULL 이다.
-- 칸 추가만이라 옛 앱으로 돌아가도 문제없다. 여러 번 실행해도 안전하다(칸이 없을 때만 ALTER).
SET @add_schedule_live_posting = (SELECT IF(COUNT(*) = 0, 'ALTER TABLE user_schedule ADD COLUMN live_posting_id BIGINT NULL', 'SELECT 1') FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'user_schedule' AND column_name = 'live_posting_id');
PREPARE stmt FROM @add_schedule_live_posting;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
