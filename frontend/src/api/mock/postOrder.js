// 게시글 목록 순서(mock). 서버 PostMapper.findPosts 의 ORDER BY 와 같다. 아무것도 import 하지 않아 node 테스트가 바로 부른다.
const SORT_COUNTS = {
  latest: () => 0,
  views: (p) => p.viewCount ?? 0,
  likes: (p) => (p.likes ?? []).length,
  scraps: (p) => (p.scraps ?? []).length,
}

export const POST_SORTS = Object.keys(SORT_COUNTS)

/** 고정 글 먼저(나중에 고정한 글이 위), 그다음 고른 기준 내림차순, 같으면 최신순·id 큰 순 */
export const byPinThenSort = (sort) => (a, b) =>
  (a.pinnedAt == null) - (b.pinnedAt == null) ||
  (b.pinnedAt ?? '').localeCompare(a.pinnedAt ?? '') ||
  SORT_COUNTS[sort](b) - SORT_COUNTS[sort](a) ||
  b.createdAt.localeCompare(a.createdAt) ||
  b.id - a.id
