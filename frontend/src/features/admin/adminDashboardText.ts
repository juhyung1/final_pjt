import type { RouteLocationRaw } from 'vue-router'
import type { AdminDashboard, AdminDashboardDay, AdminDashboardTodo } from '@/types/admin'

// 대시보드 화면에 쓰는 글자·계산. 화면 파일에는 조립만 남긴다.

export const formatCount = (n: number) => `${n.toLocaleString('ko-KR')}`

/** 0~1 비율을 소수 첫째 자리 백분율 글자로. */
export const formatRate = (rate: number) => `${(rate * 100).toFixed(1)}%`

export const formatLatency = (ms: number | null) =>
  ms === null ? '-' : `${ms.toLocaleString('ko-KR')}ms`

/** '2026-12-15' → '12/15'. */
export const shortDate = (iso: string) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`

export interface DashboardStat {
  label: string
  value: string
  note: string
}

/** 위쪽 큰 숫자 4개. 어제 호출 수는 최근 7일(오래된 날부터) 중 끝에서 두 번째다. */
export function dashboardStats(d: AdminDashboard): DashboardStat[] {
  const yesterday = d.dailyCalls.at(-2)?.calls ?? 0
  return [
    {
      label: '회원',
      value: formatCount(d.totalUsers),
      note: `오늘 신규 +${formatCount(d.newUsersToday)}`,
    },
    // 로그인 시각을 저장하지 않아 "오늘 AI 작업을 요청한 회원"으로 센다(서버 ai_job.created_at)
    { label: '오늘 활성', value: formatCount(d.activeUsersToday), note: '오늘 AI를 쓴 회원' },
    {
      label: '오늘 AI 호출',
      value: formatCount(d.aiToday.calls),
      note: `어제 ${formatCount(yesterday)}회`,
    },
    {
      label: '오늘 AI 오류',
      value: formatCount(d.aiToday.errors),
      note: `호출의 ${formatRate(d.aiToday.errorRate)}`,
    },
  ]
}

export interface TodoItem {
  label: string
  count: number
  to: RouteLocationRaw
}

/** 처리할 일. 링크를 누르면 같은 조건의 목록이 열린다(요약은 공고 관리의 "요약 만들기"로 처리한다). */
export function todoItems(todo: AdminDashboardTodo): TodoItem[] {
  const postings = (query: Record<string, string>) => ({ name: 'AdminPosting', query })
  return [
    { label: '검수 대기', count: todo.pendingReviews, to: { name: 'AdminRequirement' } },
    {
      label: '추출 실패 공고',
      count: todo.failedExtracts,
      to: postings({ extractStatus: 'FAILED' }),
    },
    { label: '추출 전 공고', count: todo.waitingExtracts, to: postings({ extractStatus: 'NONE' }) },
    { label: '요약 없는 공고', count: todo.missingSummaries, to: postings({}) },
  ]
}

export interface CallPoint extends AdminDashboardDay {
  /** 그래프 안의 위치(0~100). y 는 위가 0 */
  x: number
  y: number
}

/** 세로 눈금의 맨 위 값: 최댓값 이상인 1·2·5 × 10^n. 가운데 눈금도 정수가 되게 2 이상으로 둔다. */
export function chartTop(max: number): number {
  if (max <= 2) return 2
  const unit = 10 ** Math.floor(Math.log10(max))
  return ([1, 2, 5, 10].find((step) => step * unit >= max) ?? 10) * unit
}

export function callPoints(days: AdminDashboardDay[]): CallPoint[] {
  const top = chartTop(Math.max(0, ...days.map((day) => day.calls)))
  return days.map((day, i) => ({
    ...day,
    x: days.length < 2 ? 50 : (i / (days.length - 1)) * 100,
    y: 100 - (day.calls / top) * 100,
  }))
}
