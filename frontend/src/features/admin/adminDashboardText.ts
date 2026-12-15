import type { AdminDashboardDay } from '@/types/admin'

// 대시보드 화면에 쓰는 글자·계산. 화면 파일에는 조립만 남긴다.

/** 활성 사용자 정의. 로그인 시각 칸이 없어 "AI 작업을 요청한 회원"으로 센다(서버 ai_job.created_at). */
export const ACTIVE_USER_NOTE = '오늘 활성 사용자는 오늘(서울 기준) AI 작업을 요청한 서로 다른 회원 수예요.'

export const UNCOLLECTED = '미수집'

export const formatCount = (n: number) => `${n.toLocaleString('ko-KR')}`

/** 0~1 비율을 소수 첫째 자리 백분율 글자로. */
export const formatRate = (rate: number) => `${(rate * 100).toFixed(1)}%`

export const formatLatency = (ms: number | null) => (ms === null ? '-' : `${ms.toLocaleString('ko-KR')}ms`)

/** '2026-12-15' → '12/15'. */
export const shortDate = (iso: string) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`

/** 막대 높이용 비율(0~100). 최댓값이 0 이면 모두 0. */
export function barPercent(day: AdminDashboardDay, days: AdminDashboardDay[]): number {
  const max = Math.max(0, ...days.map((d) => d.calls))
  return max === 0 ? 0 : Math.round((day.calls / max) * 100)
}
