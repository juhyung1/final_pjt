/** 숫자가 올라가는 움직임의 순수 계산. 되튐 없이 끝으로 갈수록 느려지는 ease-out-cubic 이다. */
export function easeOutCubic(t: number): number {
  const x = Math.min(1, Math.max(0, t))
  return 1 - (1 - x) ** 3
}

/** from 에서 to 로 duration(ms) 동안 가는 중 elapsed(ms) 시점의 정수 값. 끝나면 정확히 to 이다. */
export function countUpValue(from: number, to: number, elapsed: number, duration: number): number {
  if (duration <= 0 || elapsed >= duration) return to
  return Math.round(from + (to - from) * easeOutCubic(elapsed / duration))
}
