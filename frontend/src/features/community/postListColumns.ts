// S-23 게시글 표의 칸 너비. 머리 줄(PostListHead)과 글 한 줄(PostListItem)이 같은 값을 써서 열이 맞는다.
// 제목 칸은 남는 너비를 모두 차지하고, 좁은 화면(md 미만)에서는 칸 너비 없이 한 줄씩 쌓인다.
export const POST_COLUMN = {
  author: 'md:w-38',
  job: 'md:w-30',
  comment: 'md:w-20',
  view: 'md:w-16 md:tabular-nums',
  like: 'md:w-16 md:tabular-nums',
  date: 'md:w-24',
} as const
