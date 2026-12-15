import { buildPointLabels } from './pointLabels.ts'
import type { TimelineAxis, TimelinePoint } from '@/types/analysis'

// S-16 "변화 흐름" 아래 "이전 ↔ 지금" 나란히 비교와 움직임 분기. Vue·API 에 기대지 않는 순수 함수다.

export type CompareState = 'empty' | 'single' | 'multi'

export interface CompareSide {
  /** "12/12" 또는 같은 날이면 "12/12 분석 2" */
  label: string
  experience: number | null
  preference: number | null
}

export interface CompareAxis {
  key: TimelineAxis
  before: number | null
  after: number | null
  /** 지금 - 이전(소수 첫째 자리). 둘 중 하나라도 근거가 없으면 null. */
  delta: number | null
}

export interface TimelineCompare {
  state: CompareState
  /** 그래프에 쓰는 점(line)이 없으면 null */
  current: CompareSide | null
  /** 바로 앞 분석. state 가 multi 일 때만 있다. */
  previous: CompareSide | null
  axes: CompareAxis[]
}

const AXIS_KEYS: TimelineAxis[] = ['experience', 'preference']

const sideOf = (point: TimelinePoint, label: string): CompareSide => ({
  label,
  experience: point.experience,
  preference: point.preference,
})

/** 가장 새 분석(지금)과 그 바로 앞 분석(이전)을 짝지어 축마다 변화량을 계산한다. 없던 쪽은 null. */
export function buildCompare(points: TimelinePoint[]): TimelineCompare {
  const used = points.filter((p) => p.line)
  const labels = buildPointLabels(points)
  const labelOf = (p: TimelinePoint) => labels.get(p.analysisId)?.text ?? ''
  if (!used.length) return { state: 'empty', current: null, previous: null, axes: [] }
  const cur = used[used.length - 1]
  const prev = used.length > 1 ? used[used.length - 2] : null
  const axes = AXIS_KEYS.map((key) => {
    const after = cur[key]
    const before = prev ? prev[key] : null
    return {
      key,
      before,
      after,
      delta: before === null || after === null ? null : Math.round((after - before) * 10) / 10,
    }
  })
  return {
    state: prev ? 'multi' : 'single',
    current: sideOf(cur, labelOf(cur)),
    previous: prev ? sideOf(prev, labelOf(prev)) : null,
    axes,
  }
}

/** 움직임 방식. 움직임 줄이기 설정이면 애니메이션 없이 끝 모양을 바로 보여 준다. */
export type SweepMode = 'sweep' | 'none'
export const sweepMode = (reducedMotion: boolean): SweepMode => (reducedMotion ? 'none' : 'sweep')

/** 막대 길이(0~100%). 값이 없거나 범위 밖이면 0~100 으로 맞춘다. */
export const barPercent = (value: number | null): number =>
  value === null || Number.isNaN(value) ? 0 : Math.min(100, Math.max(0, value))

/** "+12.5" / "-3" / "변화 없음" / "" (비교 불가) */
export function deltaText(delta: number | null): string {
  if (delta === null) return ''
  if (delta === 0) return '변화 없음'
  return `${delta > 0 ? '+' : ''}${Number.isInteger(delta) ? delta : delta.toFixed(1)}`
}
