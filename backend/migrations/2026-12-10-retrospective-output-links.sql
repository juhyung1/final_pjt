-- 회고 결과물 링크를 여러 개(최대 5개) 저장 (12/10). retrospective 에 JSON 배열 글자를 담는 칸 output_links 를 더한다.
-- output_link 는 그대로 두고 첫 링크를 계속 적는다(AI 회고 코칭의 hasOutputLink·되돌리기가 읽는다). 칸만 더하는 변경이라 되돌려도 안전하다.
-- 운영 DB 에 한 번만 실행한다. 빈 DB 는 루트 schema.sql 로 이미 만들어지므로 이 파일이 필요 없다.
-- ADD COLUMN 은 다시 실행하면 "이미 있는 칸" 오류가 나므로 멱등하지 않다. 이미 만든 DB 에서는 실행하지 않는다.
ALTER TABLE retrospective ADD COLUMN output_links TEXT NULL AFTER output_link;

-- (선택, 한 번만) 옛 행의 링크를 새 칸에 옮긴다. 실행하지 않아도 서버가 output_links 가 NULL 이면 output_link 한 개로 읽으므로 응답은 같다.
-- UPDATE retrospective SET output_links = JSON_ARRAY(output_link) WHERE output_link IS NOT NULL AND output_link <> '' AND output_links IS NULL;
