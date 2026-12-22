-- 관심 공고 저장 때 자동으로 만든 마감일 일정을 구분하는 칸 (12/21, WT-07).
-- source = 'SCRAP' 이면 스크랩이 만든 일정이고, 스크랩을 풀 때 이 일정만 지운다. 회원이 직접 만든 일정은 NULL 이라 지우지 않는다.
-- 칸 추가만이라 옛 앱으로 돌아가도 문제없다. 여러 번 실행해도 안전하다(칸이 없을 때만 ALTER).
SET @add_schedule_source = (SELECT IF(COUNT(*) = 0, 'ALTER TABLE user_schedule ADD COLUMN source VARCHAR(20) NULL', 'SELECT 1') FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'user_schedule' AND column_name = 'source');
PREPARE stmt FROM @add_schedule_source;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
