/** 아래로 끌어 닫는 기준: 이만큼(px) 넘게 끌면 놓을 때 닫힌다. */
export const SWIPE_CLOSE_DISTANCE = 80
/** 빠르게 튕겨도 닫힌다: 속도(px/ms)가 이 값을 넘고 끈 거리가 SWIPE_FLICK_MIN_DISTANCE 이상일 때. */
export const SWIPE_FLICK_SPEED = 0.6
export const SWIPE_FLICK_MIN_DISTANCE = 24

/** 손을 뗀 순간 닫을지 정한다. dy 는 아래로 끈 거리(px, 위로는 0), dt 는 누른 뒤 걸린 시간(ms). */
export function shouldCloseBySwipe(dy: number, dt: number): boolean {
  if (dy > SWIPE_CLOSE_DISTANCE) return true
  return dy >= SWIPE_FLICK_MIN_DISTANCE && dt > 0 && dy / dt > SWIPE_FLICK_SPEED
}
