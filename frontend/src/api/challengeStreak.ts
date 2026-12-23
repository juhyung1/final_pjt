// JL13 연속 기록·배지 계산(방식 A: 서버 변경 없이 화면에서 계산). 화면 없이 날짜 문자열만 다루는 순수 함수다.
// 기준: docs/ares-0410/decisions/2026-12-03-JL13-연속-기록-배지-설계.md
// - 기록한 날: 인증 내역(체크아웃·실험)의 서로 다른 activityDate. 같은 날 여러 건 = 1일.
// - 오늘(Asia/Seoul) 이후 날짜는 기록한 날·연속에서 뺀다. 챌린지 기간 밖 날짜도 뺀다.
// - 현재 연속: 진행 중(ONGOING)일 때만. 오늘 기록이 없으면 어제까지 센다.
// 날짜는 'YYYY-MM-DD' 문자열을 UTC 기준 "일 번호"로 바꿔 계산한다(브라우저 시간대·서머타임 영향 없음).
// 이 파일은 node 테스트(tests/challenge-streak.test.mjs)가 직접 읽으므로 타입 import 만 쓴다(값 import 없음).
import type {
  CalendarDay,
  CalendarInput,
  CalendarWeek,
  MonthDay,
  StreakBadge,
  StreakCertification,
  StreakSummary,
  SummarizeInput,
} from '@/types/challenge'

const DAY_MS = 86_400_000
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

/** 연속 배지의 기준 일수 */
export const STREAK_BADGE_DAYS = [3, 7]

/** 지금 Asia/Seoul 날짜 'YYYY-MM-DD' */
export function seoulToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(now)
}

/** 'YYYY-MM-DD' → 일 번호(1970-01-01 = 0). 형식이 틀리거나 없는 날짜(2026-02-30 등)면 null */
export function dayNumber(date: unknown): number | null {
  if (typeof date !== 'string' || !DATE_PATTERN.test(date)) return null
  const [y, m, d] = date.split('-').map(Number) as [number, number, number]
  const ms = Date.UTC(y, m - 1, d)
  const back = new Date(ms)
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== m - 1 || back.getUTCDate() !== d) {
    return null
  }
  return ms / DAY_MS
}

/** 일 번호 → 'YYYY-MM-DD' */
export function dateOf(day: number): string {
  return new Date(day * DAY_MS).toISOString().slice(0, 10)
}

/**
 * 인증할 수 있는 마지막 날짜: 챌린지 종료일과 오늘(Asia/Seoul) 중 이른 날.
 * 서버는 오늘 이후 날짜의 활동 인증을 409 ACTIVITY_IN_FUTURE 로 막으므로, 인증 후보를 이 날짜까지로 미리 줄인다.
 */
export function lastCertifiableDate(endDate: string, today: string = seoulToday()): string {
  return endDate < today ? endDate : today
}

/** 목표 달성 여부. 목표가 0 이하면 달성으로 보지 않는다(서버 progress 도 rate 0). */
export function goalReached(achieved: number, targetCount: number): boolean {
  return targetCount > 0 && achieved >= targetCount
}

/** S-27 달성도 글자. 목표를 채우면 "목표 달성 · 인증 8회", 아니면 "3 / 6"(목표 0 이하도 이쪽). */
export function progressLabel(achieved: number, targetCount: number): string {
  return goalReached(achieved, targetCount)
    ? `목표 달성 · 인증 ${achieved}회`
    : `${achieved} / ${targetCount}`
}

/** S-27 달성도 막대의 읽어 주는 글자(aria-valuetext). 목표를 채우면 "목표 달성, 인증 8건". */
export function progressValueText(achieved: number, targetCount: number): string {
  return goalReached(achieved, targetCount)
    ? `목표 달성, 인증 ${achieved}건`
    : `인증 ${achieved}건, 목표 ${targetCount}건`
}

/** 인증 내역 → 날짜별 건수(일 번호 → 그날 인증 건수, 기간·오늘 필터 전). 형식이 틀린 날짜는 뺀다. */
function countByDay(certifications: StreakCertification[] | null | undefined): Map<number, number> {
  const counts = new Map<number, number>()
  for (const cert of certifications ?? []) {
    const day = dayNumber(cert?.activityDate)
    if (day !== null) counts.set(day, (counts.get(day) ?? 0) + 1)
  }
  return counts
}

/** 정렬된 일 번호 배열에서 가장 긴 연속 구간의 길이 */
function longestRun(sortedDays: number[]): number {
  let best = 0
  let run = 0
  for (let i = 0; i < sortedDays.length; i++) {
    run = i > 0 && sortedDays[i] === (sortedDays[i - 1] ?? 0) + 1 ? run + 1 : 1
    if (run > best) best = run
  }
  return best
}

/**
 * 기록 현황 계산. certifications 는 participation.certifications, achieved 는 서버 달성 수(인증 건수)다.
 */
export function summarizeStreak({
  certifications,
  startDate,
  endDate,
  period,
  today,
  achieved,
  targetCount,
}: SummarizeInput): StreakSummary {
  const start = dayNumber(startDate)
  const end = dayNumber(endDate)
  const now = dayNumber(today)
  const counts = countByDay(certifications)

  const recorded: number[] = []
  const futureCounts = new Map<number, number>()
  let futureCount = 0
  for (const [day, count] of counts) {
    if (start === null || end === null || day < start || day > end) continue
    if (now !== null && day > now) {
      futureCounts.set(day, count)
      futureCount += count
    } else {
      recorded.push(day)
    }
  }
  recorded.sort((a, b) => a - b)
  const recordedSet = new Set(recorded)

  let currentStreak: number | null = null
  if (period === 'ONGOING' && now !== null && end !== null) {
    let day = Math.min(now, end)
    if (!recordedSet.has(day)) day -= 1
    currentStreak = 0
    while (recordedSet.has(day)) {
      currentStreak++
      day--
    }
  }

  const periodDays = start !== null && end !== null && end >= start ? end - start + 1 : 0
  const longestStreak = longestRun(recorded)
  const reached = goalReached(achieved, targetCount)

  const badges: StreakBadge[] = [
    {
      key: 'goal',
      label: '목표 달성',
      earned: reached,
      hint: reached ? '' : `목표까지 ${Math.max(0, targetCount - achieved)}회 남았어요`,
    },
    ...STREAK_BADGE_DAYS.filter((days) => periodDays >= days).map((days) => ({
      key: `streak${days}`,
      label: `연속 ${days}일`,
      earned: longestStreak >= days,
      hint: longestStreak >= days ? '' : `최장 ${longestStreak}일`,
    })),
  ]

  return {
    recordedDays: recorded.length,
    longestStreak,
    currentStreak,
    futureCount,
    badges,
    recordedCounts: new Map(recorded.map((day): [number, number] => [day, counts.get(day) ?? 0])),
    futureCounts,
  }
}

/** 기간 달력: 월요일 시작 7열 주 단위 행. 기간 밖 칸은 null. */
export function buildCalendar({
  startDate,
  endDate,
  today,
  recordedCounts,
  futureCounts,
}: CalendarInput): CalendarWeek[] {
  const start = dayNumber(startDate)
  const end = dayNumber(endDate)
  if (start === null || end === null || end < start) return []
  const now = dayNumber(today)
  // 1970-01-01(일 번호 0)은 목요일이라 월요일 기준 열 번호는 (day + 3) % 7.
  const column = (day: number) => (((day + 3) % 7) + 7) % 7
  const firstRowStart = start - column(start)
  const weeks: CalendarWeek[] = []
  for (let weekStart = firstRowStart; weekStart <= end; weekStart += 7) {
    const row: CalendarWeek = []
    for (let day = weekStart; day < weekStart + 7; day++) {
      if (day < start || day > end) {
        row.push(null)
        continue
      }
      row.push({
        date: dateOf(day),
        day,
        recorded: recordedCounts?.get(day) ?? 0,
        future: futureCounts?.get(day) ?? 0,
        isToday: day === now,
        isFuture: now !== null && day > now,
      })
    }
    weeks.push(row)
  }
  return weeks
}

/** 기간의 첫 달과 마지막 달('YYYY-MM'). 달력이 비어 있으면 null. */
export function calendarMonths(weeks: CalendarWeek[]): { first: string; last: string } | null {
  const days = weeks.flat().filter((cell): cell is CalendarDay => cell !== null)
  const first = days[0]
  const last = days.at(-1)
  return first && last ? { first: first.date.slice(0, 7), last: last.date.slice(0, 7) } : null
}

/** 한 달 달력: 월요일 시작 7열. 그 달이 아닌 칸은 null, 그 달이지만 챌린지 기간 밖이면 record 가 null 이다. */
export function monthRecords(weeks: CalendarWeek[], month: string): (MonthDay | null)[][] {
  const first = dayNumber(`${month}-01`)
  if (first === null) return []
  const records = new Map(weeks.flat().map((cell) => [cell?.day, cell]))
  const cells: (MonthDay | null)[] = Array.from({ length: (((first + 3) % 7) + 7) % 7 }, () => null)
  for (let day = first; dateOf(day).startsWith(month); day++) {
    cells.push({ date: dateOf(day), record: records.get(day) ?? null })
  }
  while (cells.length % 7 !== 0) cells.push(null)
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7))
}
