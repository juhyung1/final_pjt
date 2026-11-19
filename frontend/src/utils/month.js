/** 한국 시간 기준 현재 월(1~12). 브라우저 시간대와 무관하다. */
export function currentKstMonth(now = new Date()) {
  return Number(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Seoul', month: 'numeric' }).format(now))
}

/** URL 쿼리 등에서 받은 값이 1~12 정수면 그 값, 아니면 null */
export function parseMonth(value) {
  const n = Number(value)
  return Number.isInteger(n) && n >= 1 && n <= 12 ? n : null
}

/** 12월 ↔ 1월 순환 */
export function shiftMonth(month, delta) {
  return ((month - 1 + delta + 12) % 12) + 1
}

/** 달마다 붙이는 계절 이름 (화면 제목용) */
const SEASON_LABEL = ['한겨울', '늦겨울', '이른 봄', '봄', '늦봄', '초여름', '한여름', '늦여름', '초가을', '가을', '늦가을', '초겨울']
export function seasonLabel(month) {
  return SEASON_LABEL[month - 1]
}
