-- depends-on: 2026-12-21-user-schedule-source
-- 이미 저장해 둔 관심 공고의 마감일을 내 일정에 한 번 넣는다 (12/21, WT-07).
-- 마감일이 있고 오늘 이후인 공고만, 그 회원에게 같은 공고의 마감(DEADLINE) 일정이 아직 없을 때만 넣는다. 다시 실행해도 같은 행이 두 번 생기지 않는다.
-- 제목은 "<회사> <공고명>"을 95자로 자르고 " 마감"을 붙인다(일정 제목 100자 이내). 기존 데이터는 바꾸거나 지우지 않는다.
INSERT INTO user_schedule (user_id, posting_id, type, title, schedule_date, source)
SELECT s.user_id, s.posting_id, 'DEADLINE', CONCAT(LEFT(CONCAT(p.company, ' ', p.title), 95), ' 마감'), p.expires_at, 'SCRAP'
FROM scrap s JOIN job_posting p ON p.id = s.posting_id
WHERE p.expires_at IS NOT NULL AND p.expires_at >= CURDATE()
  AND NOT EXISTS (SELECT 1 FROM user_schedule u WHERE u.user_id = s.user_id AND u.posting_id = s.posting_id AND u.type = 'DEADLINE');
