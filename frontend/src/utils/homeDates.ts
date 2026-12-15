// 홈(S-05)의 날짜·시각 표시와 이번 주 체크인 계산. 날짜는 모두 'YYYY-MM-DD' 문자열이고 시간대에 흔들리지 않게 UTC 로만 계산한다.
// 오늘 날짜는 부르는 쪽이 넘긴다(테스트·서울 날짜 기준 유지).

import { summarizeStreak } from '../api/challengeStreak.ts'
import { addDays } from './calendar.ts'

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']

function parse(date: string): Date {
  const [y = 0, m = 1, d = 1] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}

/** 요일 한 글자(일~토). */
export function weekdayOf(date: string): string {
  return WEEKDAYS[parse(date).getUTCDay()] ?? ''
}

/** "12월 14일 월요일" (홈 제목 위 작은 글자). */
export function homeDateLabel(today: string): string {
  const time = parse(today)
  return `${time.getUTCMonth() + 1}월 ${time.getUTCDate()}일 ${weekdayOf(today)}요일`
}

/** "19:30" → "오후 7:30". 시각이 없거나 형식이 아니면 빈 문자열. */
export function timeLabel(time: string | null | undefined): string {
  const match = /^(\d{1,2}):(\d{2})/.exec(time ?? '')
  if (!match) return ''
  const hour = Number(match[1])
  const period = hour < 12 ? '오전' : '오후'
  return `${period} ${hour % 12 === 0 ? 12 : hour % 12}:${match[2]}`
}

/** 다음 진행 시각 문구. 오늘이면 "오늘 오후 7:30", 내일이면 "내일 …", 그 밖은 "12월 17일 …". */
export function nextAtLabel(nextAt: string | null | undefined, today: string): string {
  if (!nextAt) return ''
  const date = nextAt.slice(0, 10)
  const time = timeLabel(nextAt.slice(11, 16))
  const day =
    date === today
      ? '오늘'
      : date === addDays(today, 1)
        ? '내일'
        : `${parse(date).getUTCMonth() + 1}월 ${parse(date).getUTCDate()}일`
  return time ? `${day} ${time}` : day
}

export interface WeekDay {
  date: string
  label: string
  checked: boolean
  isToday: boolean
}

/** 오늘이 든 주(일요일 시작)의 7일. checked 는 그날 체크인이 있는지. */
export function weekDays(today: string, checkinDates: Iterable<string>): WeekDay[] {
  const done = new Set(checkinDates)
  const start = addDays(today, -parse(today).getUTCDay())
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(start, i)
    return { date, label: weekdayOf(date), checked: done.has(date), isToday: date === today }
  })
}

/** 오늘(오늘 기록이 아직 없으면 어제)부터 거꾸로 이어진 체크인 날 수. */
export function checkinStreak(today: string, checkinDates: Iterable<string>): number {
  const done = new Set(checkinDates)
  let day = done.has(today) ? today : addDays(today, -1)
  let count = 0
  while (done.has(day)) {
    count += 1
    day = addDays(day, -1)
  }
  return count
}

/**
 * 홈 "연속 기록" 위젯 값. summarizeStreak(JL13)를 그대로 쓴다: 같은 날 여러 건은 1일, 오늘 이후 날짜는 뺀다, 오늘 기록이 없으면 어제까지 센다.
 * 날짜는 체크인을 남긴 날(createdDate) 기준이다(알려진 제약 D-6 A안: 체크인의 doneDate 는 경험 날짜라서 쓰지 않는다).
 * 홈은 최근 체크인 50건만 받으므로 longest 는 "받아 온 범위 안의 최장"이다.
 */
export function homeStreak(
  today: string,
  checkinDates: Iterable<string>,
): { current: number; longest: number } {
  const dates = [...checkinDates].filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date)).sort()
  const summary = summarizeStreak({
    certifications: dates.map((activityDate) => ({ activityDate })),
    startDate: dates[0] ?? today,
    endDate: today,
    period: 'ONGOING',
    today,
    achieved: 0,
    targetCount: 0,
  })
  return { current: summary.currentStreak ?? 0, longest: summary.longestStreak }
}
