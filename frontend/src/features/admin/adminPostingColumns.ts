// A-01 공고 표의 칸 너비. 머리 줄(AdminPostingHead)과 공고 한 줄(AdminPostingRow)이 같은 값을 써서 열이 맞는다.
// 제목 칸이 남는 너비를 차지하고, 좁은 화면(lg 미만)에서는 칸 너비 없이 줄마다 쌓인다.
export const POSTING_COLUMN = {
  company: 'lg:w-28 lg:shrink-0',
  job: 'lg:w-24 lg:shrink-0',
  due: 'lg:w-12 lg:shrink-0',
  split: 'lg:w-14 lg:shrink-0',
  status: 'lg:w-20 lg:shrink-0',
  actions: 'lg:w-32 lg:shrink-0',
} as const
