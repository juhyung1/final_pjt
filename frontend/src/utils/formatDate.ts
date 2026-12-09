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

/**
 * 서버 일시(ISO-8601)를 'N월 N일 HH:MM' 으로 바꾼다. 서버는 시간대 표시 없이 서버(KST) 시각을 주므로 그 시각을 그대로 읽고,
 * 시간대(Z, +09:00)가 붙어 있으면 브라우저의 현재 시간대로 바꾼다. 읽을 수 없으면 null. (예: 2026-12-08T09:05:07 → 12월 8일 09:05)
 */
export function formatMonthDayTime(dateTime: string | null | undefined): string | null {
  if (!dateTime) return null
  const pad = (n: number) => String(n).padStart(2, '0')
  const plain = /^\d{4}-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/.exec(dateTime)
  if (plain) return `${Number(plain[1])}월 ${Number(plain[2])}일 ${plain[3]}:${plain[4]}`
  const d = new Date(dateTime)
  if (Number.isNaN(d.getTime())) return null
  return `${d.getMonth() + 1}월 ${d.getDate()}일 ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
