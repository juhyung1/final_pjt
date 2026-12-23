// 기록 잔디(날짜 칸)의 칸·달 이름 계산. 서버·화면을 모르는 순수 함수라 node 테스트가 그대로 불러 쓴다.

/** 한 번에 보이는 주 수(약 6개월). 월별 막대 6개와 같은 기간이다. */
export const GRASS_WEEKS = 26

export type GrassLevel = 0 | 1 | 2 | 3 | 4

export interface GrassDay {
  date: string
  count: number
  /** 색 단계: 0건, 1건, 2건, 3건, 4건 이상 */
  level: GrassLevel
}

export interface GrassWeek {
  /** 이 주에서 달이 바뀌면 그 달 이름("12월"). 아니면 빈 글자 */
  label: string
  /** 일요일부터 토요일까지. 마지막 날 뒤의 칸은 null */
  days: (GrassDay | null)[]
}

const DAY_MS = 86_400_000
const parse = (date: string) => Date.parse(`${date}T00:00:00Z`)
const format = (time: number) => new Date(time).toISOString().slice(0, 10)

/** 'YYYY-MM-DD' 에서 weeks 주만큼 옮긴 날짜. 이전·다음 기간을 볼 때 쓴다. */
export const shiftWeeks = (date: string, weeks: number) => format(parse(date) + weeks * 7 * DAY_MS)

/**
 * 바로 앞 기간의 마지막 날 = 지금 보이는 첫 칸(일요일)의 전날. 끝나는 날을 그대로 26주 옮기면
 * 수요일에 끝나는 기간의 앞 기간도 수요일에 끝나, 그 주 목~토요일이 어느 쪽에도 안 보인다.
 */
export const previousEnd = (weeks: GrassWeek[], end: string) => {
  const first = weeks[0]?.days[0]?.date
  return first ? format(parse(first) - DAY_MS) : end
}

/** 날짜 목록(기록 하나당 한 줄)을 end 가 든 주까지 weeks 주의 칸으로 만든다. */
export function buildGrass(dates: string[], end: string, weeks = GRASS_WEEKS): GrassWeek[] {
  const counts = new Map<string, number>()
  for (const date of dates) counts.set(date, (counts.get(date) ?? 0) + 1)
  const last = parse(end)
  const firstSunday = last - new Date(last).getUTCDay() * DAY_MS - (weeks - 1) * 7 * DAY_MS
  let month = ''
  const result = Array.from({ length: weeks }, (_, w) => {
    const days = Array.from({ length: 7 }, (_, d) => {
      const time = firstSunday + (w * 7 + d) * DAY_MS
      if (time > last) return null
      const date = format(time)
      const count = counts.get(date) ?? 0
      return { date, count, level: Math.min(count, 4) as GrassLevel }
    })
    const start = format(firstSunday + w * 7 * DAY_MS).slice(0, 7)
    const label = start === month ? '' : `${Number(start.slice(5))}월`
    month = start
    return { label, days }
  })
  // 첫 달이 한두 주만 걸치면 다음 달 이름과 글자가 겹쳐 뺀다
  if (result[0] && result.slice(1, 3).some((week) => week.label)) result[0].label = ''
  return result
}

/** 'YYYY-MM-DD' → '12월 4일'. 형식이 맞지 않으면 그대로 돌려준다. */
export function dateLabel(date: string): string {
  const match = /^\d{4}-(\d{2})-(\d{2})$/.exec(date)
  return match ? `${Number(match[1])}월 ${Number(match[2])}일` : date
}

/** 칸에 든 기록 수의 합 */
export const grassTotal = (weeks: GrassWeek[]) =>
  weeks.reduce((sum, week) => sum + week.days.reduce((n, day) => n + (day?.count ?? 0), 0), 0)

const TIP_TITLES = 3

/** 칸의 말풍선 글: 날짜와 건수, 그 아래에 기록 제목(최대 3개, 나머지는 "외 N건"). */
export function dayTip(label: string, count: number, titles: string[] = []): string {
  if (!count) return `${label}\n기록 없음`
  const rest = titles.length - TIP_TITLES
  return [
    `${label} · ${count}건`,
    ...titles.slice(0, TIP_TITLES),
    ...(rest > 0 ? [`외 ${rest}건`] : []),
  ].join('\n')
}
