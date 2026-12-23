-- 화면 용어를 '체크아웃'으로 바꾼 뒤에도 운영에 남은 챌린지 하나의 제목과 설명을 맞춘다. (WT-07)
-- 예시 챌린지가 아니라 운영자 화면에서 등록한 글이라 2026-12-22-z-demo-challenge-checkout-wording.sql 에는 들어 있지 않았다.
-- 제목이 정확히 같은 행만 바꾼다. 참여·인증 기록과 수정 시각은 그대로다. 다시 실행해도 결과가 같다.
UPDATE challenge
SET description = REPLACE(description, '체크인', '체크아웃'),
    title = '7일 연속 1분 체크아웃',
    updated_at = updated_at
WHERE title = '7일 연속 1분 체크인';
