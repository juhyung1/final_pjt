/** 커뮤니티 표시 공용 */
export const CATEGORY_LABEL = {
  FREE: '자유',
  REVIEW: '후기',
}

/** '2026-11-19T06:04:11' → 오늘이면 '06:04', 아니면 '11.19' (다른 해면 '2025.11.19') */
export function postTime(iso, now = new Date()) {
  if (!iso) return ''
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(now)
  const [date, time] = iso.split('T')
  if (date === today) return time.slice(0, 5)
  const [y, m, d] = date.split('-')
  return y === today.slice(0, 4) ? `${m}.${d}` : `${y}.${m}.${d}`
}

/** '2026-11-19T06:04:11' → '2026.11.19 06:04' */
export function fullTime(iso) {
  if (!iso) return ''
  const [date, time] = iso.split('T')
  return `${date.replaceAll('-', '.')} ${time.slice(0, 5)}`
}
