-- 고용24에서 가져온 공고는 직무(job_role)를 정하지 않으므로 job_posting.job_role_id 를 NULL 허용으로 바꾼다. FK 는 그대로 둔다.
ALTER TABLE job_posting MODIFY job_role_id BIGINT NULL;
