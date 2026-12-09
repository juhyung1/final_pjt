// "방금 전 · N분 전 · N시간 전 · 어제 · N일 전" 을 만들고, 7일이 지나면 절대 날짜(YYYY.MM.DD)로 보여 준다. now 를 받아서 테스트할 수 있다.
const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
const pad = (n: number) => String(n).padStart(2, '0')

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
}

/** "2026.12.08" (브라우저 시간대 기준) */
export function absoluteDate(value: string | Date): string {
  const d = typeof value === 'string' ? new Date(value) : value
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`
}

/** "2026.12.08 14:05" — <time title> 에 쓰는 자세한 시각 */
export function absoluteDateTime(value: string | Date): string {
  const d = typeof value === 'string' ? new Date(value) : value
  if (Number.isNaN(d.getTime())) return ''
  return `${absoluteDate(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** 값이 날짜로 읽히지 않으면 빈 문자열. 미래 시각(서버·기기 시계 차이)은 "방금 전" 으로 본다. */
export function relativeTime(value: string | Date, now: Date = new Date()): string {
  const d = typeof value === 'string' ? new Date(value) : value
  const time = d.getTime()
  if (Number.isNaN(time)) return ''
  const diff = now.getTime() - time
  if (diff < MINUTE) return '방금 전'
  if (diff < HOUR) return `${Math.floor(diff / MINUTE)}분 전`
  // 같은 날이면 시간 단위, 달력상 하루 전이면 "어제" 로 쓴다.
  const days = Math.round((startOfDay(now) - startOfDay(d)) / DAY)
  if (days <= 0) return `${Math.floor(diff / HOUR)}시간 전`
  if (days === 1) return '어제'
  if (days <= 7) return `${days}일 전`
  return absoluteDate(d)
}
