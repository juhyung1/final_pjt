// 진행 기록(WF28) 막대 그래프의 좌표 계산. 서버·화면·axios 를 모르는 순수 함수라 node 테스트(frontend/tests)가 그대로 불러 쓴다.
// 그래서 이 파일은 타입이 아닌 값을 `@/` 경로로 불러오지 않는다.
import type { PlotPoint, ProgressPoint, ScoredCheckin } from './types/progress'

/** 그래프에 한 번에 보이는 날짜(막대) 개수(가장 최근 것부터). */
export const MAX_POINTS = 6

// Figma 그래프 카드(852×523) 안의 좌표. 눈금 0 은 y=419, 맨 위 눈금은 y=106, 막대 가운데는 x=93.2 ~ 770.6 사이에 놓인다.
export const CHART = {
  width: 852,
  height: 523,
  left: 51,
  right: 811,
  zeroY: 419,
  topY: 106,
  firstX: 93.2,
  lastX: 770.6,
  barWidth: 44,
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
  barWidth: 22,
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

/** 날짜 목록(기록 하나당 한 줄) → 날짜별 그날의 기록 수. 오래된 날짜부터, 마지막 limit 개만 돌려준다. */
export function buildActivityPoints(dates: string[], limit = MAX_POINTS): ProgressPoint[] {
  const perDay = new Map<string, number>()
  for (const date of dates) perDay.set(date, (perDay.get(date) ?? 0) + 1)
  const all = [...perDay.keys()].sort().map((date) => {
    const count = perDay.get(date) ?? 0
    return { date, label: dateLabel(date), value: count, count }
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

const DAY_MS = 86_400_000
const BAR_RADIUS = 5
const VALUE_LABEL_SPACE = 28
const DATE_LABEL_SPACE = 34
const MIN_HIT_RISE = 56
/** 이웃한 막대 가운데의 최소 간격(상자 폭 대비). 날짜가 붙어 있어도 막대와 날짜 글자가 겹치지 않는다. */
const MIN_GAP_RATIO = 0.115

/**
 * 날짜 → x 좌표. 실제 날짜 간격에 비례해 놓아 열흘 뒤 기록과 다음 날 기록이 다르게 보인다.
 * 너무 붙는 날짜만 최소 간격까지 벌린다. 날짜로 읽을 수 없으면 같은 간격으로 놓는다.
 */
function xPositions(dates: string[], box: ChartBox): number[] {
  const span = box.lastX - box.firstX
  if (dates.length === 1) return [box.firstX + span / 2]
  const days = dates.map((date) => Date.parse(`${date}T00:00:00Z`) / DAY_MS)
  const first = days[0] ?? 0
  const total = (days.at(-1) ?? 0) - first
  const isDated = days.every(Number.isFinite) && total > 0
  const xs = days.map((day, i) =>
    isDated
      ? box.firstX + (span * (day - first)) / total
      : box.firstX + (span * i) / (days.length - 1),
  )
  const gap = Math.min(box.width * MIN_GAP_RATIO, span / (dates.length - 1))
  for (let i = 1; i < xs.length; i++) xs[i] = Math.max(xs[i] ?? 0, (xs[i - 1] ?? 0) + gap)
  xs[xs.length - 1] = box.lastX
  for (let i = xs.length - 2; i >= 0; i--) xs[i] = Math.min(xs[i] ?? 0, (xs[i + 1] ?? 0) - gap)
  xs[0] = box.firstX
  return xs
}

/** 막대 하나의 모양. 바닥(눈금 0)에서 값 높이까지이고 위쪽 모서리만 둥글다. 옆 막대와 잇지 않는다. */
export function barPath(p: PlotPoint, box: ChartBox): string {
  const left = p.x - box.barWidth / 2
  const right = p.x + box.barWidth / 2
  const r = Math.max(0, Math.min(BAR_RADIUS, box.zeroY - p.y))
  return [
    `M${left} ${box.zeroY}`,
    `V${p.y + r}`,
    `Q${left} ${p.y} ${left + r} ${p.y}`,
    `H${right - r}`,
    `Q${right} ${p.y} ${right} ${p.y + r}`,
    `V${box.zeroY}`,
    'Z',
  ].join(' ')
}

/**
 * 막대를 고르는 영역. 값 글자부터 날짜 글자까지 덮고, 폭은 날짜 최소 간격보다 좁아 옆 영역과 겹치지 않는다.
 * 값이 작은 막대도 눌리게 바닥 위로 MIN_HIT_RISE 만큼은 늘 확보한다.
 */
export function barHitArea(p: PlotPoint, box: ChartBox) {
  const width = Math.min(box.barWidth * 2, Math.floor(box.width * MIN_GAP_RATIO) - 1)
  const top = Math.min(p.y - VALUE_LABEL_SPACE, box.zeroY - MIN_HIT_RISE)
  return { x: p.x - width / 2, y: top, width, height: box.zeroY + DATE_LABEL_SPACE - top }
}

/** 날짜·값을 그래프 좌표로 옮긴다(기본은 Figma 좌표). 날짜가 하나면 가운데에 둔다. */
export function plotPoints(
  points: ProgressPoint[],
  yMax: number,
  box: ChartBox = CHART,
): PlotPoint[] {
  const height = box.zeroY - box.topY
  const xs = xPositions(
    points.map((p) => p.date),
    box,
  )
  return points.map((p, i) => ({
    ...p,
    x: xs[i] ?? box.firstX,
    y: box.zeroY - (p.value / yMax) * height,
  }))
}
