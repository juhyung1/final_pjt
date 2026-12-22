// 진행 기록(WF28) 그래프의 점 계산. 서버·화면·axios 를 모르는 순수 함수라 node 테스트(frontend/tests)가 그대로 불러 쓴다.
// 그래서 이 파일은 타입이 아닌 값을 `@/` 경로로 불러오지 않는다.
import type { PlotPoint, ProgressPoint, ScoredCheckin } from './types/progress'

/** 그래프에 한 번에 보이는 점 개수(가장 최근 것부터). */
export const MAX_POINTS = 6

// Figma 그래프 카드(852×523) 안의 좌표. 눈금 0 은 y=419, 맨 위 눈금은 y=106, 점은 x=93.2 ~ 770.6 사이에 같은 간격이다.
export const CHART = {
  width: 852,
  height: 523,
  left: 51,
  right: 811,
  zeroY: 419,
  topY: 106,
  firstX: 93.2,
  lastX: 770.6,
} as const

/** 그래프 좌표 상자. 폭이 좁은 화면은 CHART_COMPACT 를 쓴다. */
export type ChartBox = Record<keyof typeof CHART, number>

// 좁은 화면용 좌표. 큰 좌표를 그대로 줄이면 글자가 5px 안팎이 되어, 휴대폰 폭에 가까운 상자를 따로 쓴다.
export const CHART_COMPACT: ChartBox = {
  width: 340,
  height: 330,
  left: 34,
  right: 328,
  zeroY: 285,
  topY: 114,
  firstX: 56,
  lastX: 306,
}

/** '2026-12-04' → '12/4'. 좁은 그래프의 날짜 라벨. 형식이 맞지 않으면 그대로 돌려준다. */
export function shortDateLabel(date: string): string {
  const match = /^\d{4}-(\d{2})-(\d{2})$/.exec(date)
  return match ? `${Number(match[1])}/${Number(match[2])}` : date
}

/** 'YYYY-MM-DD' → '12월 4일'. 형식이 맞지 않으면 그대로 돌려준다. */
export function dateLabel(date: string): string {
  const match = /^\d{4}-(\d{2})-(\d{2})$/.exec(date)
  return match ? `${Number(match[1])}월 ${Number(match[2])}일` : date
}

/** 날짜 목록(기록 하나당 한 줄) → 날짜별 누적 기록 수. 오래된 날짜부터, 마지막 limit 개만 돌려준다. */
export function buildActivityPoints(dates: string[], limit = MAX_POINTS): ProgressPoint[] {
  const perDay = new Map<string, number>()
  for (const date of dates) perDay.set(date, (perDay.get(date) ?? 0) + 1)
  let total = 0
  const all = [...perDay.keys()].sort().map((date) => {
    const count = perDay.get(date) ?? 0
    total += count
    return { date, label: dateLabel(date), value: total, count }
  })
  return all.slice(-limit)
}

/** 체크아웃 → 날짜별 "또 하고 싶음" 평균(소수 첫째 자리). 점수가 없는 체크아웃은 빼고, 오래된 날짜부터 마지막 limit 개. */
export function buildPreferencePoints(
  checkins: ScoredCheckin[],
  limit = MAX_POINTS,
): ProgressPoint[] {
  const perDay = new Map<string, number[]>()
  for (const { doneDate, retryIntent } of checkins) {
    if (retryIntent === null) continue
    perDay.set(doneDate, [...(perDay.get(doneDate) ?? []), retryIntent])
  }
  const all = [...perDay.keys()].sort().map((date) => {
    const scores = perDay.get(date) ?? []
    const mean = scores.reduce((sum, n) => sum + n, 0) / scores.length
    return { date, label: dateLabel(date), value: Math.round(mean * 10) / 10, count: scores.length }
  })
  return all.slice(-limit)
}

/** 세로 눈금 맨 위 값. 5 칸으로 나누고, 값이 5 를 넘으면 5 의 배수로 올린다. */
export function yMaxOf(points: ProgressPoint[]): number {
  const max = Math.max(0, ...points.map((p) => p.value))
  return Math.max(5, Math.ceil(max / 5) * 5)
}

/** 점을 그래프 좌표로 옮긴다(기본은 Figma 좌표). 점이 하나면 가운데에 둔다. */
export function plotPoints(
  points: ProgressPoint[],
  yMax: number,
  box: ChartBox = CHART,
): PlotPoint[] {
  const span = box.lastX - box.firstX
  const height = box.zeroY - box.topY
  return points.map((p, i) => ({
    ...p,
    x: points.length === 1 ? box.firstX + span / 2 : box.firstX + (span * i) / (points.length - 1),
    y: box.zeroY - (p.value / yMax) * height,
  }))
}
