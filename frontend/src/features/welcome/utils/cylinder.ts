// 실린더 캐러셀 계산(순수 함수). 카드를 원통 둘레에 일정 간격으로 세우고, 앞을 보는 정도로 밝기를 정한다.
// "turn" 은 지금까지 넘긴 칸 수다. 0~n-1 로 접지 않고 늘리거나 줄여서, 원통이 먼 길로 되감기지 않게 한다.

/** 끌기 1px 이 돌리는 각도(deg) */
export const DEG_PER_PX = 0.28
/** 한 칸이 안 되게 끌어도 이만큼(px) 넘으면 한 칸 넘긴다 */
export const FLICK_PX = 40

/** 카드 n장이 겹치지 않게 서는 원통 반지름(px). 정다각형의 내접 반지름 공식. */
export function cylinderRadius(cardWidth: number, count: number, gap = 28): number {
  return Math.round((cardWidth + gap) / (2 * Math.tan(Math.PI / count)))
}

export function normalizeDegrees(angle: number): number {
  return ((angle % 360) + 360) % 360
}

/** 카드가 정면을 볼수록 1, 뒤를 볼수록 0. angle 은 원통이 돈 각도(deg). */
export function facing(angle: number, index: number, count: number): number {
  const world = normalizeDegrees(index * (360 / count) + angle)
  return (1 + Math.cos((world * Math.PI) / 180)) / 2
}

/** turn 을 카드 번호(0~n-1)로 접는다. */
export function wrapIndex(turn: number, count: number): number {
  return ((turn % count) + count) % count
}

/** index 번 카드를 가장 가까운 방향으로 앞에 가져오는 turn. */
export function nearestTurn(turn: number, index: number, count: number): number {
  const forward = wrapIndex(index - turn, count)
  return turn + (forward > count / 2 ? forward - count : forward)
}

/** 끌기를 놓았을 때 맞춰 설 turn. dx 는 끈 거리(px, 왼쪽이 음수)이고 왼쪽으로 끌면 다음 카드다. */
export function snapTurn(turn: number, dx: number, count: number): number {
  const steps = Math.round((-dx * DEG_PER_PX) / (360 / count))
  if (steps !== 0) return turn + steps
  return Math.abs(dx) >= FLICK_PX ? turn - Math.sign(dx) : turn
}
