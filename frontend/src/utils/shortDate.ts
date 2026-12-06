import { formatMonthDay } from './formatDate.ts'

// Figma 커뮤니티·챌린지 화면의 짧은 날짜("12/11", "12/01 - 12/21"). Vue·API 에 기대지 않는 순수 함수다.
// 'YYYY-MM-DD' 를 'MM/DD' 로 줄이는 일은 formatDate.ts 의 formatMonthDay 가 맡는다.

/** "2026-12-02T21:00:00" 같은 날짜·시각 값에서 날짜만 떼어 "12/02" 로. 값이 없으면 빈 문자열. */
export function monthDayOf(value: string | null | undefined): string {
  return formatMonthDay(String(value ?? '').split('T')[0])
}

/** ("2026-12-01", "2026-12-21") → "12/01 - 12/21" */
export function formatShortRange(start: string, end: string): string {
  return `${formatMonthDay(start)} - ${formatMonthDay(end)}`
}
