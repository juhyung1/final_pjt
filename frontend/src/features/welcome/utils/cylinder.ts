// 실린더 캐러셀 계산. 카드를 원통 안쪽 둘레에 일정 간격으로 세우고, 앞을 보는 정도로 밝기를 정한다.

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

/** 지금 정면에 가장 가까운 카드 번호. */
export function frontIndex(angle: number, count: number): number {
  const step = 360 / count
  return Math.round(normalizeDegrees(Math.round(-angle / step) * step) / step) % count
}

/** 스크롤 진행도(0~1)를 원통 회전각으로 바꾼다. 한 바퀴를 넘기지 않아 처음과 끝이 이어지지 않는다. */
export function scrollAngle(progress: number, count: number): number {
  const step = 360 / count
  return -progress * step * (count - 1)
}
