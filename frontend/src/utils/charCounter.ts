// 글자 수 세기 표시(예: "312 / 1000"). 90% 부터 주의, 넘으면 위험.
export type CounterState = 'normal' | 'warn' | 'over'

export const COUNTER_WARN_RATIO = 0.9

export function counterState(length: number, max: number): CounterState {
  if (max <= 0) return 'normal'
  if (length > max) return 'over'
  return length >= max * COUNTER_WARN_RATIO ? 'warn' : 'normal'
}

/** 스크린리더에 알릴 문구. 상태가 바뀌어 주의·초과가 됐을 때만 문구가 있고, 평소에는 빈 문자열이다. */
export function counterAnnouncement(length: number, max: number): string {
  const state = counterState(length, max)
  if (state === 'over') return `${length - max}자 넘었어요`
  if (state === 'warn') return `${max - length}자 남았어요`
  return ''
}
