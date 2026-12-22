-- 이메일 가입·비밀번호 찾기 (WT-07, 12/22). 칸 추가만 하므로 옛 앱도 그대로 돈다. 빈 DB 는 루트 schema.sql 이 같은 칸을 만든다.
-- email_verified_at: 이메일 인증으로 가입한 시각. 기존 회원은 NULL(확인한 적 없음 → 비밀번호 찾기 대상 아님).
-- password_version: 비밀번호를 바꿀 때마다 1 올린다. 값이 다른 로그인 세션은 서버가 끊는다.
ALTER TABLE users ADD COLUMN email_verified_at DATETIME NULL, ADD COLUMN password_version INT NOT NULL DEFAULT 0;
