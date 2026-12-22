-- 온보딩(첫 둘러보기)을 봤는지 계정에 저장한다 (12/21 QA, WT-07). users.onboarding_seen_at: 처음 본 시각, 아직 안 봤으면 NULL.
-- 로그인 전용 전환과 함께, 브라우저를 바꿔도 첫 둘러보기가 다시 뜨지 않게 한다(예전에는 브라우저 localStorage 에만 있었다).
-- 설계: docs/inji0212/changes/2026-12-21-로그인-전용-접근과-온보딩-계정-저장.md
-- 여러 번 실행해도 안전하다: information_schema 로 칸이 있는지 보고 없을 때만 ALTER 한다(MySQL 은 ADD COLUMN IF NOT EXISTS 를 지원하지 않는다).
-- 칸 추가만이고 기존 행은 NULL("아직 안 봄")이라, 기존 회원은 한 번 둘러보기를 보게 된다. 옛 앱으로 돌아가도 문제없다(옛 앱은 이 칸을 읽지 않는다).
SET @add_onboarding_seen_at = (SELECT IF(COUNT(*) = 0, 'ALTER TABLE users ADD COLUMN onboarding_seen_at DATETIME NULL', 'SELECT 1') FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'users' AND column_name = 'onboarding_seen_at');
PREPARE stmt FROM @add_onboarding_seen_at;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
