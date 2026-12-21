-- 공유 링크를 주인이 언제든 복사·연장하게: 토큰을 AES-256-GCM 으로 암호화한 값을 share_link.token_enc 에 둔다. (WT-07)
-- 설계: docs/inji0212/changes/2026-12-21-공유-링크-복사-연장-마스킹.md
-- 여러 번 실행해도 안전하다: 칸은 information_schema 로 있는지 보고 없을 때만 ALTER 한다(MySQL 은 ADD COLUMN IF NOT EXISTS 를 지원하지 않는다).
-- 기존 행은 NULL 로 남는다(원문이 없어 되돌릴 수 없다). 그 링크는 계속 열리고 연장은 되지만 복사는 안 되고 '링크 다시 만들기'를 쓴다.
-- 칸 추가만이라 옛 앱으로 돌아가도 문제없다(옛 앱은 이 칸을 읽지 않는다). 암호화 키(SHARE_TOKEN_KEY)가 없으면 새 행도 NULL 이다.
SET @add_token_enc = (SELECT IF(COUNT(*) = 0, 'ALTER TABLE share_link ADD COLUMN token_enc VARCHAR(255) NULL AFTER token_hash', 'SELECT 1') FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'share_link' AND column_name = 'token_enc');
PREPARE stmt FROM @add_token_enc;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
