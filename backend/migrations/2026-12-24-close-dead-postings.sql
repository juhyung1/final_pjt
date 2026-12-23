-- 상시 채용으로 올라가 있지만 원문이 404인 공고 3건을 마감 처리해 목록에서 뺀다. (WT-07)
-- 2026-12-24 00:28(한국 시간)에 원문과 회사의 현재 공고 목록을 확인했다. 실제 마감일은 알 수 없어 확인 전날로 적는다.
-- 지우지 않으므로 관심 공고·지원 기록·자기소개서와 요구 역량은 그대로 남는다. 되돌리려면 expires_at 을 NULL 로 바꾼다.
UPDATE job_posting
SET expires_at = '2026-12-23'
WHERE expires_at IS NULL
  AND source_url IN (
    'https://careers.daangn.com/jobs/role/5046759003/',
    'https://miridih.career.greetinghr.com/ko/o/9224',
    'https://cashwalk12.career.greetinghr.com/ko/o/245034'
  );
