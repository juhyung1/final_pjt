// 홈 "내 직무 분석" 선 그래프의 순수 계산. 분석 이력(GET /analyses) → 직무별 선. 화면·네트워크 코드가 없어 node 테스트가 읽는다.
import type { AnalysisHistoryItem } from '@/types/analysis'
import { dayDiff } from './homeView.ts'

export interface TrendPoint {
  date: string
  /** 0~100. 기록이 부족해 점수가 없던 분석이면 null(선이 끊긴다). */
  score: number | null
}

export interface TrendSeries {
  id: number
  name: string
  points: TrendPoint[]
  /** 가장 최근 점수. 아직 점수가 없으면 null. */
  latest: number | null
  /** 이 기간의 첫 점수에서 마지막 점수까지 달라진 값. 점수가 두 번 이상 있어야 나온다. */
  delta: number | null
}

export interface HomeTrend {
  dates: string[]
  series: TrendSeries[]
}

const dateOf = (item: AnalysisHistoryItem): string =>
  (item.createdAt ?? item.periodEnd).slice(0, 10)

/** 그래프에서 고를 수 있는 가장 긴 기간(일). 분석 이력도 이만큼 읽는다. */
export const TREND_MAX_DAYS = 30

/**
 * 최신순 분석 이력을 최근 days 일을 덮을 때까지 쪽마다 읽는다. 하루에 여러 번 분석하면 첫 쪽만으로는 기간 앞부분이 빠진다.
 * 기간보다 오래된 분석이 나오거나 끝까지 읽으면 멈춘다. 읽다 실패하면 그대로 던진다(일부만 그리지 않는다).
 */
export async function readTrendHistory(
  fetchPage: (page: number) => Promise<{ content: AnalysisHistoryItem[]; totalElements: number }>,
  today: string,
  days = TREND_MAX_DAYS,
): Promise<AnalysisHistoryItem[]> {
  const items: AnalysisHistoryItem[] = []
  for (let page = 0; ; page += 1) {
    const { content, totalElements } = await fetchPage(page)
    items.push(...content)
    const oldest = content.at(-1)
    if (!oldest || items.length >= totalElements || dayDiff(dateOf(oldest), today) >= days)
      return items
  }
}

/**
 * 오늘까지 days 일 안의 분석을 날짜마다 하나(그날 마지막 것)로 모아 직무별 선으로 만든다. 직무 순서는 id 순이라 색이 바뀌지 않는다.
 * 근거 기록이 지워진 분석(INVALIDATED)은 점수가 더는 맞지 않아 뺀다. 분석 화면의 변화 흐름(buildTimeline)과 같은 기준이다.
 */
export function buildHomeTrend(
  history: AnalysisHistoryItem[],
  today: string,
  days: number,
): HomeTrend {
  const byDate = new Map<string, AnalysisHistoryItem>()
  const valid = history.filter((item) => item.status !== 'INVALIDATED')
  for (const item of valid.sort((a, b) => a.id - b.id)) byDate.set(dateOf(item), item)
  const all = [...byDate.entries()].sort(([a], [b]) => a.localeCompare(b))
  const shown = all.filter(([date]) => {
    const ago = dayDiff(date, today)
    return ago >= 0 && ago < days
  })

  const names = new Map<number, string>()
  for (const [, item] of all) for (const s of item.scores) names.set(s.jobRoleId, s.jobRoleName)

  const scoreIn = (item: AnalysisHistoryItem, id: number): number | null => {
    const value = item.scores.find((s) => s.jobRoleId === id)?.experienceScore ?? null
    return value === null ? null : Math.min(100, Math.max(0, Math.round(value)))
  }
  const newest = all.at(-1)?.[1]
  const series = [...names.entries()]
    .sort(([a], [b]) => a - b)
    .map(([id, name]) => {
      const points = shown.map(([date, item]) => ({ date, score: scoreIn(item, id) }))
      const known = points.flatMap((p) => (p.score === null ? [] : [p.score]))
      const first = known[0]
      const last = known.at(-1)
      return {
        id,
        name,
        points,
        latest: newest ? scoreIn(newest, id) : null,
        delta: known.length > 1 && first !== undefined && last !== undefined ? last - first : null,
      }
    })
  return { dates: shown.map(([date]) => date), series }
}

/** 날짜의 가로 위치(0~100%). 실제 날짜 간격대로 놓고, 점이 하나면 가운데다. */
export function trendX(dates: string[], index: number): number {
  const first = dates[0]
  const last = dates.at(-1)
  const date = dates[index]
  if (!first || !last || !date || first === last) return 50
  return (dayDiff(first, date) / dayDiff(first, last)) * 100
}

export interface TrendPath {
  line: string
  /** 선 아래를 바닥(0점)까지 채우는 모양 */
  area: string
}

/**
 * 점수가 이어진 구간마다 SVG path(0~100 좌표). 점 하나짜리 구간은 선이 없어 뺀다.
 * 두 점의 가운데에서 휘는 곡선이라 점을 정확히 지나고, 두 점수 사이를 벗어나 부풀지 않는다(디자인 목업 v2 의 smooth).
 */
export function trendPaths(points: TrendPoint[]): TrendPath[] {
  const dates = points.map((p) => p.date)
  const runs: { x: number; y: number }[][] = [[]]
  points.forEach((point, i) => {
    if (point.score === null) runs.push([])
    else runs.at(-1)?.push({ x: trendX(dates, i), y: 100 - point.score })
  })
  return runs.flatMap((run) => {
    const [first, ...rest] = run
    const last = rest.at(-1)
    if (!first || !last) return []
    let from = first
    let line = `M${first.x},${first.y}`
    for (const to of rest) {
      const mid = (from.x + to.x) / 2
      line += ` C${mid},${from.y} ${mid},${to.y} ${to.x},${to.y}`
      from = to
    }
    return [{ line, area: `${line} L${last.x},100 L${first.x},100Z` }]
  })
}

/** 가로축에 적을 날짜. 양 끝은 늘 적고, 가운데는 앞뒤와 minGap(%) 넘게 떨어진 것만 적는다. */
export function trendTicks(dates: string[], minGap = 18): { date: string; x: number }[] {
  const ticks = dates.map((date, i) => ({ date, x: trendX(dates, i) }))
  const kept: { date: string; x: number }[] = []
  ticks.forEach((tick, i) => {
    const before = kept.at(-1)
    const isLast = i === ticks.length - 1
    if (isLast || !before || (tick.x - before.x >= minGap && 100 - tick.x >= minGap))
      kept.push(tick)
  })
  return kept
}
