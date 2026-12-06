/** 'YYYY-MM-DD' 를 'MM/DD' 로 줄인다. 형식이 맞지 않으면 그대로 돌려준다. (예: 2026-12-03 → 12/03) */
export function formatMonthDay(date: string): string {
  const match = /^\d{4}-(\d{2})-(\d{2})$/.exec(date)
  return match ? `${match[1]}/${match[2]}` : date
}

/** 오늘 날짜를 'YYYY-MM-DD' 로 돌려준다(브라우저의 현재 시간대 기준). */
export function todayString(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
