-- =========================================================
-- 개발용 계정만 넣는 시드 (실제 데이터 seed-data.sql 과 함께 사용)
-- 순서: schema.sql → dev-users.sql → seed-data.sql
-- =========================================================
USE jecheol;

-- 계정 (개발용 비밀번호: admin = dev-admin-1234, member1·member2 = dev-member-1234)
INSERT INTO users (user_id, login_id, password_hash, name, nickname, role) VALUES
 (1, 'admin',   '$2a$10$/qXUv2JxYc.vRFPFoUR0yOOSFGU3u1jbvRaVVd5qBUF/zra1TQeyO', '운영자', '제철한상', 'ADMIN'),
 (2, 'member1', '$2a$10$AOfqaSNHWdTtrdTBCHtqVuZe1wmHYMMaYWDyyr7IzZfmUmYysj7tS', '회원일', '연근러버', 'MEMBER'),
 (3, 'member2', '$2a$10$AOfqaSNHWdTtrdTBCHtqVuZe1wmHYMMaYWDyyr7IzZfmUmYysj7tS', '회원이', '두부장인', 'MEMBER');
