// 운영 표(공고 관리·챌린지 등록·회원 권한)가 함께 쓰는 모양.

/** 표 상태(AdminTableStatus)의 점 색 */
export type AdminStatusTone = 'idle' | 'active' | 'waiting' | 'done' | 'failed'

/** 표 머리 줄. 좁은 화면에서는 줄이 쌓이므로 숨긴다. */
export const TABLE_HEAD =
  'hidden items-center gap-4 border-b border-line px-5 py-3 font-component text-xs font-semibold text-ink-muted lg:flex'

/** 표 한 줄. 좁은 화면에서는 제목이 첫 줄을 다 쓰고 나머지 값이 그 아래에 이어서 흐른다. */
export const TABLE_ROW =
  'flex flex-wrap items-center gap-x-3 gap-y-2 px-5 py-4 text-label text-ink transition-colors duration-fast hover:bg-surface-faint lg:flex-nowrap lg:gap-4'

/** 표 한 줄의 제목 칸 */
export const TABLE_TITLE = 'min-w-0 basis-full lg:flex-1 lg:basis-0'

/** 표를 감싸는 상자 */
export const TABLE_BOX = 'overflow-hidden rounded-lg border border-line-card bg-surface'

/** A-03 챌린지 표의 칸 너비. 제목이 남는 너비를 차지한다. */
export const CHALLENGE_COLUMN = {
  job: 'lg:w-36 lg:shrink-0',
  range: 'lg:w-32 lg:shrink-0',
  status: 'lg:w-24 lg:shrink-0',
  actions: 'lg:w-12 lg:shrink-0',
} as const

/** 챌린지 기간(서버 period) → 표 상태 */
export const CHALLENGE_STATUSES: Record<
  string,
  { label: string; tone: AdminStatusTone } | undefined
> = {
  UPCOMING: { label: '예정', tone: 'waiting' },
  ONGOING: { label: '진행 중', tone: 'active' },
  ENDED: { label: '종료', tone: 'idle' },
}

/** A-04 회원 표의 칸 너비 */
export const USER_COLUMN = {
  account: 'lg:w-52 lg:shrink-0',
  role: 'lg:w-48 lg:shrink-0',
  joined: 'lg:w-24 lg:shrink-0',
} as const
