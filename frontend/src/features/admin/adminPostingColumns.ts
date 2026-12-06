// A-01 공고 표의 칸 너비. 머리 줄(AdminPostingHead)과 공고 한 줄(AdminPostingRow)이 같은 값을 써서 열이 맞는다.
// 제목 칸이 남는 너비를 차지하고, 좁은 화면(lg 미만)에서는 칸 너비 없이 줄마다 쌓인다.
export const POSTING_COLUMN = {
  company: 'lg:w-33',
  job: 'lg:w-25.5',
  due: 'lg:w-23',
  split: 'lg:w-23',
  status: 'lg:w-45',
  actions: 'lg:w-56',
} as const
