/** 월별 막대 하나. month 는 'YYYY-MM', label 은 막대 아래 글자("12월"). */
export interface MonthCount {
  month: string
  label: string
  count: number
}

const monthIndex = (date: string) => Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1

/** 두 날짜('YYYY-MM-DD')가 걸친 달의 수. 6월 28일부터 12월 24일까지면 7 이다. */
export const monthSpan = (from: string, to: string) => monthIndex(to) - monthIndex(from) + 1

/**
 * 날짜(ISO, 앞 7자리가 'YYYY-MM') 목록을 최근 months 개월로 센다. 오늘이 든 달이 마지막이고 기록이 없는 달은 0 이다.
 * 기간 밖 날짜와 빈 값은 세지 않는다.
 */
export function monthlyCounts(
  dates: (string | null | undefined)[],
  today: string,
  months = 6,
): MonthCount[] {
  const last = monthIndex(today)
  const counts = new Map<string, number>()
  for (const date of dates) {
    if (date) counts.set(date.slice(0, 7), (counts.get(date.slice(0, 7)) ?? 0) + 1)
  }
  return Array.from({ length: months }, (_, i) => {
    const index = last - (months - 1 - i)
    const monthNumber = (index % 12) + 1
    const month = `${Math.floor(index / 12)}-${String(monthNumber).padStart(2, '0')}`
    return { month, label: `${monthNumber}월`, count: counts.get(month) ?? 0 }
  })
}
