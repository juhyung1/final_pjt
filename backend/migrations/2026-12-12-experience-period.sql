-- 경험 기간: done_date(시작일)는 그대로 두고 종료일과 진행 중 표시를 더한다. end_date NULL = 하루짜리 또는 진행 중.
ALTER TABLE experience ADD COLUMN end_date DATE NULL, ADD COLUMN ongoing BOOLEAN NOT NULL DEFAULT FALSE;
