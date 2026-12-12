import { holdReasonText, scoreText } from '@/api/analyses'
import { lineSegments } from '@/api/analysisTimeline'
import { buildPointLabels, dropOverlappingTicks } from './pointLabels'
import type { TimelineAxis, TimelineMarker, TimelinePoint } from '@/types/analysis'

// S-16 "변화 흐름" 카드의 그래프·표를 그리는 순수 계산. 점(TimelinePoint) → SVG 좌표·표 한 줄.
// 그래프는 가로 320 단위 기준으로 그리고 폭에 맞춰 줄어든다.

export const CHART = {
  width: 320,
  padLeft: 30,
  padRight: 14,
  top: 10,
  bottom: 140,
  axisLabelY: 158,
  markerY: 178,
  height: 190,
} as const

export const AXES: {
  key: TimelineAxis
  label: string
  dash: string
  shape: 'circle' | 'diamond'
  /** 선·점 색(Tailwind 글자색 클래스). SVG 는 stroke-current·fill-current 로 이 색을 따른다. */
  colorClass: string
}[] = [
  {
    key: 'experience',
    label: '해 본 정도',
    dash: '',
    shape: 'circle',
    colorClass: 'text-primary-600',
  },
  {
    key: 'preference',
    label: '다시 하고 싶은 정도',
    dash: '5 4',
    shape: 'diamond',
    colorClass: 'text-success-600',
  },
]

export const xOf = (index: number, count: number): number =>
  count <= 1
    ? (CHART.padLeft + CHART.width - CHART.padRight) / 2
    : CHART.padLeft + (index * (CHART.width - CHART.padLeft - CHART.padRight)) / (count - 1)

export const yOf = (value: number): number =>
  CHART.top + ((100 - value) / 100) * (CHART.bottom - CHART.top)

/** 마름모 점의 꼭짓점 좌표 문자열. */
export const diamond = (x: number, y: number): string =>
  `${x},${y - 4.5} ${x + 4.5},${y} ${x},${y + 4.5} ${x - 4.5},${y}`

/** 'YYYY-MM-DD…' → 'MM/DD'. 형식이 틀리면 빈 문자열. */
export function shortDate(text: string | null | undefined): string {
  return typeof text === 'string' && text.length >= 10 ? text.slice(5, 10).replace('-', '/') : ''
}

export interface SeriesDot {
  key: string
  x: number
  y: number
  hollow: boolean
}

export interface Series {
  axis: (typeof AXES)[number]
  /** 점이 둘 이상 이어진 조각만 선으로 그린다(polyline points 문자열). */
  segments: string[]
  dots: SeriesDot[]
}

export function buildSeries(points: TimelinePoint[]): Series[] {
  const count = points.length
  return AXES.map((axis) => ({
    axis,
    segments: lineSegments(points, axis.key)
      .filter((segment) => segment.length > 1)
      .map((segment) => segment.map((p) => `${xOf(p.index, count)},${yOf(p.value)}`).join(' ')),
    dots: points.flatMap((point, index) => {
      const value = point[axis.key]
      if (!point.line || value === null) return []
      return [
        {
          key: `${axis.key}-${point.analysisId}`,
          x: xOf(index, count),
          y: yOf(value),
          hollow: point.status === 'STALE',
        },
      ]
    }),
  }))
}

/** 가로 눈금 글자: 점이 많으면 하나 걸러서 단다(전체 값은 표에 있다). 마지막은 항상 단다. */
export function buildTicks(points: TimelinePoint[]) {
  const n = points.length
  const labels = buildPointLabels(points)
  const step = n > 6 ? 2 : 1
  const ticks = points
    .map((point, index) => ({ point, index }))
    .filter(({ index }) => index === n - 1 || (n - 1 - index) % step === 0)
    .map(({ point, index }) => {
      const text = labels.get(point.analysisId)?.tick ?? shortDate(point.periodEnd)
      return {
        key: point.analysisId,
        x: xOf(index, n),
        // 마지막 눈금은 오른쪽 끝에 맞춰 "(2)" 같은 뒤쪽 글이 잘리지 않게 한다.
        anchor: index === n - 1 && n > 1 ? ('end' as const) : ('middle' as const),
        text,
      }
    })
  return dropOverlappingTicks(ticks)
}

/** 실험 표시 글자(▲ 시작, ★ 완료). 한 점에 여럿이면 가로로 나란히 둔다. 지금 보는 실험은 크고 진하게. */
export function buildMarkerGlyphs(points: TimelinePoint[]) {
  return points.flatMap((point, index) =>
    point.markers.map((marker, i) => ({
      key: `${point.analysisId}-${marker.experimentId}-${marker.kind}`,
      x: xOf(index, points.length) + (i - (point.markers.length - 1) / 2) * 12,
      glyph: marker.kind === 'START' ? '▲' : '★',
      current: marker.current,
    })),
  )
}

/** 그래프의 대체 글(스크린 리더). 같은 값이 아래 표에 있다. */
export function chartLabel(points: TimelinePoint[], jobRoleName: string): string {
  const parts = AXES.map((axis) => {
    const values = points.filter((p) => p.line && p[axis.key] !== null)
    if (!values.length) return `${axis.label} 근거 부족`
    const first = scoreText(values[0][axis.key])
    const last = scoreText(values[values.length - 1][axis.key])
    return `${axis.label} ${first}에서 ${last}`
  })
  return `${jobRoleName} ${parts.join(', ')}, ${points.length}번 분석. 같은 값이 아래 표에 있어요.`
}

const STATUS_NOTES: Record<string, string> = {
  STALE: '그 뒤 기록이 바뀌었어요',
  INVALIDATED: '근거가 지워져서 선에서 뺐어요',
}

function truncate(text: string, max = 20): string {
  return text.length > max ? `${text.slice(0, max)}…` : text
}

export interface TimelineRowMarker extends TimelineMarker {
  key: string
  label: string
  name: string
}

export interface TimelineRow {
  point: TimelinePoint
  period: string
  /** 같은 날 구분 글("12/12 분석 2"). 같은 날이 없으면 빈 문자열. */
  sameDay: string
  latest: boolean
  experience: string
  preference: string
  statusNote: string
  hold: string
  markers: TimelineRowMarker[]
}

function periodText(point: TimelinePoint): string {
  return point.periodStart && point.periodEnd
    ? `${shortDate(point.periodStart)}~${shortDate(point.periodEnd)}`
    : '기간 없음'
}

export function buildRows(points: TimelinePoint[]): TimelineRow[] {
  const labels = buildPointLabels(points)
  return points.map((point) => ({
    point,
    period: periodText(point),
    sameDay: labels.get(point.analysisId)?.order ? labels.get(point.analysisId)!.text : '',
    latest: labels.get(point.analysisId)?.latest ?? false,
    experience: scoreText(point.experience),
    preference: scoreText(point.preference),
    statusNote: STATUS_NOTES[point.status] ?? '',
    hold:
      point.experience === null || point.preference === null
        ? holdReasonText(point.holdReason)
        : '',
    markers: point.markers.map((marker) => ({
      ...marker,
      key: `${marker.experimentId}-${marker.kind}`,
      label: marker.kind === 'START' ? '실험 시작' : '실험 완료',
      name: truncate(marker.task) || `실험 ${marker.experimentId}`,
    })),
  }))
}
