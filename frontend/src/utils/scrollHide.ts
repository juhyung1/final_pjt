/** 이 높이(px)까지는 맨 위로 보고 떠 있는 버튼을 늘 보인다. */
const TOP_ZONE = 80
/** 손끝이 조금 흔들린 정도(px)는 방향으로 보지 않는다. */
const MIN_MOVE = 8

/** 스크롤 방향으로 떠 있는 버튼을 숨길지 정한다. 내리면 숨기고, 올리거나 맨 위에 있으면 보인다. */
export function nextScrollHidden(hidden: boolean, previousY: number, currentY: number): boolean {
  if (currentY <= TOP_ZONE) return false
  if (Math.abs(currentY - previousY) < MIN_MOVE) return hidden
  return currentY > previousY
}

/** 방향을 다시 잴 기준 위치. 조금씩 천천히 움직인 거리도 쌓이게, 충분히 움직였을 때만 옮긴다. */
export function nextScrollAnchor(previousY: number, currentY: number): number {
  return Math.abs(currentY - previousY) < MIN_MOVE ? previousY : currentY
}
