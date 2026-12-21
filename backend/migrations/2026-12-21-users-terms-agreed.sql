-- 회원가입 필수 약관 동의 시각(이용약관·개인정보 수집·이용). (WT-07)
-- 이 칸이 생기기 전에 가입한 회원은 NULL 이다. 동의 없이 가입할 수 없으므로 새 가입은 항상 채워진다(AccountService.requireAgreements).
-- 여러 번 실행해도 안전하다: information_schema 로 칸이 없을 때만 ALTER 한다.
SET @add_terms = (SELECT IF(COUNT(*) = 0, 'ALTER TABLE users ADD COLUMN terms_agreed_at DATETIME NULL', 'SELECT 1') FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'users' AND column_name = 'terms_agreed_at');
PREPARE stmt FROM @add_terms;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
SET @add_privacy = (SELECT IF(COUNT(*) = 0, 'ALTER TABLE users ADD COLUMN privacy_agreed_at DATETIME NULL', 'SELECT 1') FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'users' AND column_name = 'privacy_agreed_at');
PREPARE stmt FROM @add_privacy;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
