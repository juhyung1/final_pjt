-- 기존 데이터는 마이그레이션 시점의 공고 내용으로 채운다.
ALTER TABLE scrap ADD COLUMN title_snapshot VARCHAR(255), ADD COLUMN company_snapshot VARCHAR(255), ADD COLUMN expires_at_snapshot DATE;
UPDATE scrap s JOIN job_posting p ON p.id = s.posting_id SET s.title_snapshot = p.title, s.company_snapshot = p.company, s.expires_at_snapshot = p.expires_at;
ALTER TABLE scrap MODIFY title_snapshot VARCHAR(255) NOT NULL, MODIFY company_snapshot VARCHAR(255) NOT NULL;
