// 달력 계산(Vue 와 무관한 순수 함수). 날짜 글자는 모두 'YYYY-MM-DD' 다.
const pad = (n: number): string => String(n).padStart(2, '0')

/** 'YYYY-MM' 달의 날짜 칸. 월요일부터 시작하고 앞뒤 빈 칸은 null 이다. 한 줄이 7칸이다. */
export function monthWeeks(month: string): (string | null)[][] {
  const [year, mon] = month.split('-').map(Number)
  const first = new Date(year, mon - 1, 1)
  const lead = (first.getDay() + 6) % 7 // 월요일 0 … 일요일 6
  const days = new Date(year, mon, 0).getDate()
  const cells: (string | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: days }, (_, i) => `${month}-${pad(i + 1)}`),
  ]
  while (cells.length % 7 !== 0) cells.push(null)
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7))
}

/** 'YYYY-MM' 에서 delta 달 뒤(음수면 앞) 달. */
export function shiftMonth(month: string, delta: number): string {
  const [year, mon] = month.split('-').map(Number)
  const d = new Date(year, mon - 1 + delta, 1)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
}

/** '2026-12' → '2026년 12월' */
export function monthTitle(month: string): string {
  const [year, mon] = month.split('-')
  return `${year}년 ${Number(mon)}월`
}

/** '2026-12-17' → '12월 17일' */
export function dayTitle(date: string): string {
  const [, mon, day] = date.split('-')
  return `${Number(mon)}월 ${Number(day)}일`
}

/** 'YYYY-MM-DD' 에서 n 일 뒤(음수면 앞) 날짜. 시간대와 상관없이 UTC 날짜로 계산한다. */
export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

/** 'YYYY-MM' 이 minMonth 보다 앞이면 minMonth. 공고 달력은 지난달로 가지 않는다. */
export function clampMonth(month: string, minMonth: string): string {
  return month < minMonth ? minMonth : month
}
