-- depends-on: 2026-12-07-skill-tag-suggestion
-- 알림에서 AI 화면으로 이동 (12/07 WD-01, 이인지). ai_job 에 RETRO 작업의 대상 실험 칸 experiment_id 를 더한다.
-- FK 는 걸지 않는다(experience_id 와 같다). 이미 만든 RETRO 작업은 NULL 로 남고, 알림을 누르면 실험 목록으로 간다.
-- 운영 DB 에 한 번만 실행한다. 빈 DB 는 루트 schema.sql 로 이미 만들어지므로 이 파일이 필요 없다.
-- 다시 실행하면 "이미 있는 칸" 오류가 나므로 멱등하지 않다. 이미 만든 DB 에서는 실행하지 않는다.
ALTER TABLE ai_job ADD COLUMN experiment_id BIGINT NULL AFTER experience_id;
