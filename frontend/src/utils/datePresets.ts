// 날짜 빠른 선택(오늘·이번 주·이번 달·최근 3개월)의 순수 계산. 모두 사용자 컴퓨터의 현지 시간 기준이고 날짜 글자는 'YYYY-MM-DD' 다.
// 주는 월요일에 시작한다(utils/calendar.ts 의 달력과 같다).
export type RangePresetKey = 'today' | 'thisWeek' | 'thisMonth' | 'last3Months'
export type SinglePresetKey = 'today' | 'tomorrow' | 'nextMonday'

export interface DateRangeValue {
  from: string
  to: string
}

export const RANGE_PRESETS: { key: RangePresetKey; label: string }[] = [
  { key: 'today', label: '오늘' },
  { key: 'thisWeek', label: '이번 주' },
  { key: 'thisMonth', label: '이번 달' },
  { key: 'last3Months', label: '최근 3개월' },
]

export const SINGLE_PRESETS: { key: SinglePresetKey; label: string }[] = [
  { key: 'today', label: '오늘' },
  { key: 'tomorrow', label: '내일' },
  { key: 'nextMonday', label: '다음 주 월요일' },
]

const pad = (n: number): string => String(n).padStart(2, '0')

/** Date 를 현지 시간의 'YYYY-MM-DD' 로 만든다(toISOString 은 UTC 라 한국 새벽에 하루 어긋난다). */
export function toDateText(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
}

/** 그 주 월요일(월 0 … 일 6 으로 센 요일만큼 되돌린다). */
function mondayOf(date: Date): Date {
  return addDays(date, -((date.getDay() + 6) % 7))
}

/**
 * 기간 빠른 선택의 시작·끝 날짜. maxDate 를 주면 끝 날짜를 그 날짜까지로 자른다(미래를 못 고르는 기간 칸용).
 * 이번 주는 월요일~일요일, 이번 달은 1일~말일, 최근 3개월은 3개월 전 같은 날~오늘(그 날이 없는 달이면 말일)이다.
 */
export function rangePreset(
  key: RangePresetKey,
  now: Date = new Date(),
  maxDate?: string,
): DateRangeValue {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  let from = today
  let to = today
  if (key === 'thisWeek') {
    from = mondayOf(today)
    to = addDays(from, 6)
  } else if (key === 'thisMonth') {
    from = new Date(today.getFullYear(), today.getMonth(), 1)
    to = new Date(today.getFullYear(), today.getMonth() + 1, 0)
  } else if (key === 'last3Months') {
    const lastDay = new Date(today.getFullYear(), today.getMonth() - 2, 0).getDate()
    from = new Date(today.getFullYear(), today.getMonth() - 3, Math.min(today.getDate(), lastDay))
  }
  const result = { from: toDateText(from), to: toDateText(to) }
  if (maxDate && result.to > maxDate) result.to = maxDate
  if (result.from > result.to) result.from = result.to
  return result
}

/** 날짜 한 칸 빠른 선택(오늘·내일·다음 주 월요일). */
export function singlePreset(key: SinglePresetKey, now: Date = new Date()): string {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  if (key === 'tomorrow') return toDateText(addDays(today, 1))
  if (key === 'nextMonday') return toDateText(addDays(mondayOf(today), 7))
  return toDateText(today)
}
