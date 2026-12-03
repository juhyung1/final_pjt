-- job_posting.eval_split 을 NOT NULL 기본 'NONE' 으로 바꾼다 (12/03 W0-08b, 유예린 결정).
-- 운영자 공고 등록이 미지정을 NULL 로 넣어 왔으므로 기존 NULL 을 먼저 'NONE' 으로 채운 뒤 제약을 건다.
UPDATE job_posting SET eval_split = 'NONE' WHERE eval_split IS NULL;
ALTER TABLE job_posting MODIFY eval_split VARCHAR(20) NOT NULL DEFAULT 'NONE';
