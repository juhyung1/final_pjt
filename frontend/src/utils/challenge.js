/** 챌린지 상태 표시 공용 */
export const STATUS_LABEL = {
  ONGOING: '진행 중',
  UPCOMING: '예정',
  ENDED: '종료',
}

/** '2026-11-30' → '11.30' (같은 해) / '2027.01.05' */
export function shortDate(iso, baseYear = new Date().getFullYear()) {
  if (!iso) return ''
  const [y, m, d] = iso.split('-')
  return Number(y) === baseYear ? `${Number(m)}.${Number(d)}` : `${y}.${m}.${d}`
}

/** 종료까지 남은 날 (한국 날짜 기준, 당일이면 0) */
export function daysLeft(endIso, now = new Date()) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(now) // YYYY-MM-DD
  return Math.round((Date.parse(endIso) - Date.parse(today)) / 86400000)
}
