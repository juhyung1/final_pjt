-- QA 결정 D-23 후속: QA 직무 공고 태그 점검(12/12)에서 확실히 틀린 요구 한 줄을 검수 "제외"(EXCLUDED)로 바꾼다.
-- 대상: 공고 35의 역량 "UI/UX 요구 분석"(12) 요구. 근거 문장이 "개발자, PM 등 다양한 구성원과 원활하게 커뮤니케이션할 수 있는 분이 필요해요."라
--       협업·소통에 관한 것이고 UI/UX 요구 분석과 맞지 않는다.
-- 공백 분석 등은 EXCLUDED 를 세지 않는다(PostingGapMapper). 행은 지우지 않고 관리자 검수 화면에 "제외"로 남긴다.
-- 시드(data/seed/requirements_v1)로 APPROVED 가 된 AI 줄만 바꾼다. 관리자가 이미 검수한 줄(EDITED 등)이나 그 공고·위치에 줄이 없으면 아무 일도 하지 않는다.
-- 아래 문장은 data/seed/requirements_v1/seed_requirements_v1.sql 의 같은 문장을 그대로 옮겼다(새 DB 는 시드가 처음부터 EXCLUDED 로 넣는다).
UPDATE posting_requirement SET review_status = 'EXCLUDED' WHERE posting_id = 35 AND skill_id IS NULL AND competency_id = 12 AND quote_start = 1015 AND extracted_by = 'AI' AND review_status = 'APPROVED';
