// 마우스를 올려 펼치는 아코디언의 판단 규칙(Vue 에 기대지 않아 node:test 로 확인한다).
// 위 분류가 접히면 아래 분류가 위로 올라와 포인터 밑의 항목이 바뀐다. 그때 연달아 열리지 않게 "포인터가 스스로 들어온 것"만 센다.

export interface Point {
  x: number
  y: number
}

export interface Box {
  top: number
  right: number
  bottom: number
  left: number
}

export function isInside(point: Point, box: Box): boolean {
  return point.x >= box.left && point.x < box.right && point.y >= box.top && point.y < box.bottom
}

export interface HoverMove {
  /** 직전 포인터 위치. 메뉴가 열린 뒤 처음 움직인 것이면 null */
  previous: Point | null
  point: Point
  /** 지금 포인터 밑에 있는 분류 버튼 */
  button: Box
  /** 분류 목록 전체 */
  list: Box
  openIndex: number | null
  index: number
}

// 지나가는 분류가 열리지 않게 잠깐 머물러야 연다.
export const HOVER_DELAY_MS = 150
// 펼친 세부 메뉴로 돌아가며 거치는 분류는 더 오래 머물러야 연다.
export const RETURN_DELAY_MS = 400

/** 이 움직임으로 분류를 열기까지 기다릴 시간. 열면 안 되는 움직임이면 null. */
export function hoverDelay({
  previous,
  point,
  button,
  list,
  openIndex,
  index,
}: HoverMove): number | null {
  if (openIndex === index) return null
  if (!previous) return HOVER_DELAY_MS
  // 좌표가 같으면 움직인 것이 아니다(레이아웃이 바뀔 때 브라우저가 만드는 이벤트).
  if (previous.x === point.x && previous.y === point.y) return null
  // 직전 위치가 이미 버튼 안이면 들어온 것이 아니다. 가만히 있던 포인터 밑으로 버튼이 밀려온 뒤 살짝 흔들린 경우다.
  if (isInside(previous, button)) return null
  // 펼친 분류보다 아래 분류에 아래쪽에서 올라오며 들어오면, 펼친 세부 메뉴로 돌아가는 길일 수 있다.
  const isReturning =
    openIndex !== null &&
    index > openIndex &&
    previous.y >= button.bottom &&
    previous.y < list.bottom
  return isReturning ? RETURN_DELAY_MS : HOVER_DELAY_MS
}

/**
 * 분류를 눌렀을 때 열려 있을 분류. hover 로 방금 연 분류를 마우스로 누르면 닫지 않는다(올리자마자 눌러도 열려 있게).
 * 그 밖에는 누를 때마다 펼치고 접는다.
 */
export function openAfterClick(input: {
  openIndex: number | null
  index: number
  hoverOpened: number | null
}): number | null {
  if (input.openIndex !== input.index) return input.index
  return input.hoverOpened === input.index ? input.index : null
}
