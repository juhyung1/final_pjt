-- 커뮤니티 글 상단 고정 (12/21 QA, WT-07). 운영자가 글을 고정하면 고정한 시각을 남기고, 해제하면 NULL 로 돌린다.
-- 목록은 고정 글(pinned_at 이 있는 글)을 먼저, 고정 글끼리는 나중에 고정한 글을 위에 둔다.
-- 설계: docs/미지정/changes/2026-12-21-커뮤니티-글-상단-고정.md
-- 칸 추가만이라 옛 앱으로 돌아가도 문제없다(옛 앱은 이 칸을 읽지 않는다).
ALTER TABLE post ADD COLUMN pinned_at DATETIME NULL;
