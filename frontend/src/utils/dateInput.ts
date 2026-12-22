// 날짜 칸(BaseDateInput)과 날짜 선택 창의 계산(Vue 와 무관한 순수 함수). 날짜 글자는 모두 'YYYY-MM-DD' 다.
import { addDays, shiftMonth } from './calendar.ts'

const pad = (n: number): string => String(n).padStart(2, '0')

function isRealDay(year: number, month: number, day: number): boolean {
  const date = new Date(Date.UTC(year, month - 1, day))
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  )
}

// 입력하는 중에는 다 친 모양(2026-12-22, 20261222)만 날짜로 본다. "2026-1-2"를 "2026-1-25"로 이어 칠 수 있어서다.
const STRICT = /^(\d{4})(?:-(\d{2})-(\d{2})|(\d{2})(\d{2}))$/
// 칸을 벗어나거나 Enter 를 누를 때는 흔히 쓰는 모양(2026-1-5, 2026.12.22, 2026/12/22, "2026. 12. 22.")도 받는다.
const LOOSE = /^(\d{4})\s*[-./]\s*(\d{1,2})\s*[-./]\s*(\d{1,2})\s*\.?$/

/** 친 글자를 날짜로 바꾼다. 비었으면 '', 날짜가 아니거나 없는 날짜(2026-02-30)면 null. */
export function parseDateText(raw: string, { loose = false } = {}): string | null {
  const text = raw.trim()
  if (!text) return ''
  const match = STRICT.exec(text) ?? (loose ? LOOSE.exec(text) : null)
  if (!match) return null
  const [year, month, day] = match.slice(1).filter(Boolean).map(Number)
  return isRealDay(year, month, day) ? `${year}-${pad(month)}-${pad(day)}` : null
}

/** 브라우저 시간대의 오늘 */
export function localToday(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

export function isOutOfRange(date: string, min = '', max = ''): boolean {
  return Boolean(date) && ((Boolean(min) && date < min) || (Boolean(max) && date > max))
}

export function clampDate(date: string, min = '', max = ''): string {
  if (min && date < min) return min
  if (max && date > max) return max
  return date
}

/** months 달 뒤(음수면 앞)의 같은 날. 그 달에 없는 날이면 말일이다(1월 31일 + 1달 → 2월 28일). */
export function shiftDateMonth(date: string, months: number): string {
  const month = shiftMonth(date.slice(0, 7), months)
  const [year, mon] = month.split('-').map(Number)
  const last = new Date(Date.UTC(year, mon, 0)).getUTCDate()
  return `${month}-${pad(Math.min(Number(date.slice(8)), last))}`
}

/** 날짜 격자(월요일 시작)에서 누른 키가 옮겨 갈 날짜. 옮기는 키가 아니면 null. */
export function dayKeyTarget(date: string, key: string, shift = false): string | null {
  const weekday = (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7
  if (key === 'ArrowLeft') return addDays(date, -1)
  if (key === 'ArrowRight') return addDays(date, 1)
  if (key === 'ArrowUp') return addDays(date, -7)
  if (key === 'ArrowDown') return addDays(date, 7)
  if (key === 'Home') return addDays(date, -weekday)
  if (key === 'End') return addDays(date, 6 - weekday)
  if (key === 'PageUp') return shiftDateMonth(date, shift ? -12 : -1)
  if (key === 'PageDown') return shiftDateMonth(date, shift ? 12 : 1)
  return null
}

/** cols 열 격자 목록(연도·월)에서 누른 키가 옮겨 갈 순번. 옮기는 키가 아니면 null. 끝에서는 멈춘다. */
export function listKeyTarget(
  index: number,
  key: string,
  cols: number,
  length: number,
): number | null {
  const steps: Record<string, number> = {
    ArrowLeft: -1,
    ArrowRight: 1,
    ArrowUp: -cols,
    ArrowDown: cols,
    PageUp: -cols * 4,
    PageDown: cols * 4,
    Home: -length,
    End: length,
  }
  if (!Object.hasOwn(steps, key)) return null
  return Math.min(Math.max(index + steps[key], 0), length - 1)
}

/** min·max 가 없는 칸의 기본 범위: 2000년부터 올해 + 5년까지 */
const DEFAULT_FIRST_YEAR = 2000
const DEFAULT_YEARS_AHEAD = 5

const yearOf = (date: string): number => Number(date.slice(0, 4))

/**
 * 선택 창이 고를 수 있게 하는 범위. min·max 는 준 대로 따른다. 없는 쪽은 기본 범위이고,
 * 이미 저장된 값(value)이 그 밖이면 그 해까지 넓힌다.
 */
export function pickerRange(
  min: string,
  max: string,
  value: string,
  today: string,
): { min: string; max: string } {
  const picked = yearOf(value || today)
  const first = Math.min(DEFAULT_FIRST_YEAR, picked, max ? yearOf(max) : DEFAULT_FIRST_YEAR)
  const last = Math.max(yearOf(today) + DEFAULT_YEARS_AHEAD, picked, min ? yearOf(min) : 0)
  return { min: min || `${first}-01-01`, max: max || `${last}-12-31` }
}

/** 연도 목록: pickerRange 의 첫 해부터 끝 해까지 */
export function yearOptions(min: string, max: string, value: string, today: string): number[] {
  const range = pickerRange(min, max, value, today)
  const from = yearOf(range.min)
  return Array.from({ length: Math.max(yearOf(range.max) - from + 1, 1) }, (_, i) => from + i)
}

interface Box {
  width: number
  height: number
}

/** 선택 창 자리: 칸 아래, 자리가 모자라면 위. 어느 쪽도 안 되면 화면 안으로 끌어온다. 좌우도 화면 밖으로 나가지 않는다. */
export function popupPosition(
  anchor: { top: number; bottom: number; left: number },
  size: Box,
  viewport: Box,
  gap = 4,
  margin = 8,
): { top: number; left: number } {
  const maxTop = viewport.height - margin - size.height
  const below = anchor.bottom + gap
  const above = anchor.top - gap - size.height
  let top = below
  if (below > maxTop) top = above >= margin ? above : Math.max(margin, maxTop)
  const maxLeft = viewport.width - margin - size.width
  return { top, left: Math.max(margin, Math.min(anchor.left, maxLeft)) }
}
