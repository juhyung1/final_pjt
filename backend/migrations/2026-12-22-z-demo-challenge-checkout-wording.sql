-- 화면 용어를 '체크인'에서 '체크아웃'으로 바꾸면서, 이미 등록한 예시 챌린지 설명의 낱말도 맞춘다. (WT-07)
-- data/seed/demo_challenges/challenges.json 에서 낱말이 바뀐 9건만 제목으로 찾아 바꾼다. 다른 챌린지는 건드리지 않는다.
-- 수정 시각은 그대로 둔다. 다시 실행해도 결과가 같다.
UPDATE challenge
SET description = REPLACE(description, '체크인', '체크아웃'), updated_at = updated_at
WHERE description LIKE '%체크인%'
  AND title IN (
    '12월 백엔드 실습 5번 기록하기',
    'QA 테스트 케이스 3개 직접 써 보기',
    '프론트엔드 접근성 점검 4번 해 보기',
    '데이터 파이프라인 한 조각씩 만들기',
    '새해 백엔드 테스트 코드 붙이기',
    '1월 SQL 튜닝 기록 챌린지',
    '11월 데이터 품질 점검 3번',
    '느린 화면 하나 빠르게 만들기',
    '재현되는 버그 리포트 쓰기'
  );
