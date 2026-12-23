import type { TimelinePoint } from '@/types/analysis'

// S-16 같은 날 분석 구분·최신 표시. Vue·API 에 기대지 않는 순수 함수다.

/** 'YYYY-MM-DD…' → 'MM/DD'. 형식이 틀리면 빈 문자열. */
const shortDate = (text: string | null | undefined): string =>
  typeof text === 'string' && text.length >= 10 ? text.slice(5, 10).replace('-', '/') : ''

export interface PointLabel {
  /** 같은 날 분석이 여럿일 때 그 안의 순서(1부터). 하나뿐이면 0. */
  order: number
  /** 그래프 눈금용 짧은 글: "12/12" 또는 같은 날이면 "12/12 (2)". */
  tick: string
  /** 표용 글: "12/12" 또는 같은 날이면 "12/12 분석 2". */
  text: string
  /** 가장 새 분석(점 목록의 마지막) 하나만 true. */
  latest: boolean
}

/**
 * 점마다 같은 날 구분 글과 "최신" 여부를 만든다. points 는 이미 오래된 순(buildTimeline 정렬)이라
 * 같은 날 안의 순서는 그대로 만든 시각 → id 순서다. 점수·정렬은 건드리지 않는다.
 */
export function buildPointLabels(
  points: Pick<TimelinePoint, 'analysisId' | 'periodEnd' | 'createdAt'>[],
): Map<number, PointLabel> {
  // 묶는 기준은 연도까지 포함한 날짜(periodEnd, 없으면 createdAt). 날짜가 없는 점은 묶지 않는다.
  const fullDay = (p: Pick<TimelinePoint, 'periodEnd' | 'createdAt'>) =>
    (p.periodEnd ?? p.createdAt ?? '').slice(0, 10)
  const dayOf = (p: Pick<TimelinePoint, 'periodEnd' | 'createdAt'>) => fullDay(p)
  const total = new Map<string, number>()
  for (const p of points) total.set(dayOf(p), (total.get(dayOf(p)) ?? 0) + 1)
  const seen = new Map<string, number>()
  const labels = new Map<number, PointLabel>()
  points.forEach((p, index) => {
    const key = dayOf(p)
    const day = shortDate(key)
    const order = (seen.get(key) ?? 0) + 1
    seen.set(key, order)
    const multi = key.length === 10 && (total.get(key) ?? 0) > 1
    labels.set(p.analysisId, {
      order: multi ? order : 0,
      tick: multi ? `${day} (${order})` : day,
      text: multi ? `${day} 분석 ${order}` : day,
      latest: index === points.length - 1,
    })
  })
  return labels
}

const TICK_CHAR_WIDTH = 6
const TICK_GAP = 4

/**
 * 뒤에서부터 보며 글이 겹치는 앞 눈금을 뺀다(마지막 눈금은 항상 남긴다).
 * 글자 폭은 11px 글자 기준 어림값(글자당 6px). anchor 'end' 는 x 에서 왼쪽으로, 'middle' 은 양쪽으로 퍼진다.
 */
export function dropOverlappingTicks<T extends { x: number; anchor: 'end' | 'middle'; text: string }>(
  ticks: T[],
): T[] {
  const kept: T[] = []
  let leftEdge = Infinity
  for (let i = ticks.length - 1; i >= 0; i--) {
    const t = ticks[i]
    const w = t.text.length * TICK_CHAR_WIDTH
    const right = t.anchor === 'end' ? t.x : t.x + w / 2
    const left = t.anchor === 'end' ? t.x - w : t.x - w / 2
    if (right + TICK_GAP > leftEdge) continue
    kept.unshift(t)
    leftEdge = left
  }
  return kept
}
