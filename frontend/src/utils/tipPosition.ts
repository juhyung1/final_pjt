// 말풍선 자리 계산. 가리키는 칸 위 가운데에 두고, 위에 자리가 없으면 아래로, 화면 옆으로 넘치면 안쪽으로 민다.
const GAP_PX = 8
const EDGE_PX = 8

interface Size {
  width: number
  height: number
}

export function tipPosition(
  anchor: { top: number; bottom: number; left: number; width: number },
  tip: Size,
  viewportWidth: number,
): { top: number; left: number } {
  const above = anchor.top - GAP_PX - tip.height
  const centered = anchor.left + anchor.width / 2 - tip.width / 2
  return {
    top: above >= EDGE_PX ? above : anchor.bottom + GAP_PX,
    left: Math.max(EDGE_PX, Math.min(centered, viewportWidth - EDGE_PX - tip.width)),
  }
}
