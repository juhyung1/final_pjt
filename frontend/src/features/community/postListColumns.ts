// S-23 게시글 표의 칸 너비. 머리 줄(PostListHead)과 글 한 줄(PostListItem)이 같은 값을 써서 열이 맞는다.
// 제목 칸은 남는 너비를 모두 차지하고, 표가 좁으면(672px 미만) 칸 너비 없이 두 줄로 쌓인다.
// 양옆에 사이드바가 있어 화면 너비가 아니라 표 너비(@container, PostListTable)로 나눈다.
export const POST_COLUMN = {
  author: '@2xl:w-26 @2xl:pl-3',
  job: '@2xl:w-28 @2xl:pr-2',
  comment: '@2xl:w-12',
  view: '@2xl:w-12 tabular-nums',
  like: '@2xl:w-14 tabular-nums',
  date: '@2xl:w-20 tabular-nums',
} as const
