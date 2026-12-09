// 지니(genie) 전환: 패널이 화면 아래 독(dock)의 한 칸으로 빨려 들어가는 모양을 clip-path polygon 으로 만든다.
// 순수 함수라 DOM 없이 테스트할 수 있다. progress 0 = 원래 모양(전체), 1 = 독 위의 점.

export function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value))
}

export function easeInOutCubic(t: number): number {
  const x = clamp01(t)
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2
}

export const FULL_POLYGON = 'polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)'

export interface GenieOptions {
  /** 독 칸의 가로 중심 위치(0~1). */
  slotX: number
  /** 독 칸의 너비 비율(0~1). */
  slotW?: number
  /** 옆면 곡선을 그리는 가로줄 수. 많을수록 부드럽다. */
  rows?: number
}

/** 옆면이 독으로 좁혀지는 정도(0~1). 아래쪽 줄이 먼저·더 많이 좁혀지는 깔때기 모양이다. */
function squeeze(rowRatio: number, p: number): number {
  const lower = clamp01(p * 1.7) * Math.pow(rowRatio, 1.6)
  const upper = Math.pow(p, 3) * (1 - Math.pow(rowRatio, 1.6))
  return clamp01(lower + upper)
}

export function geniePolygon(progress: number, options: GenieOptions): string {
  const p = easeInOutCubic(progress)
  if (p <= 0) return FULL_POLYGON
  const { slotX, slotW = 0.05, rows = 14 } = options
  const top = 100 * Math.pow(p, 1.6)
  const left: string[] = []
  const right: string[] = []
  for (let i = 0; i <= rows; i += 1) {
    const v = i / rows
    const s = squeeze(v, p)
    const center = 0.5 + (slotX - 0.5) * s
    const half = 0.5 * (1 - (1 - slotW) * s)
    const y = top + (100 - top) * v
    left.push(`${((center - half) * 100).toFixed(2)}% ${y.toFixed(2)}%`)
    right.unshift(`${((center + half) * 100).toFixed(2)}% ${y.toFixed(2)}%`)
  }
  return `polygon(${[...left, ...right].join(', ')})`
}

/** 패널 자체를 독 쪽으로 줄이는 배율. clip-path 만으로는 내용이 잘리기만 해서 함께 쓴다. */
export function genieScale(progress: number): number {
  return 1 - 0.55 * easeInOutCubic(progress)
}
