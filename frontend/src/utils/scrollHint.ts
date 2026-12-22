/** 이 거리(px)보다 많이 내려오면 스크롤 유도 표시를 숨긴다. */
export const SCROLL_HINT_HIDE_AFTER = 80
/** 내릴 곳이 이 높이(px) 넘게 남아 있어야 "스크롤할 수 있는 화면"으로 본다. */
const MIN_SCROLLABLE = 24
/** 끝까지 남은 거리가 이 안(px)이면 다 내려온 것으로 본다(화면 배율의 소수 픽셀 오차). */
const END_SLACK = 2

/**
 * 화면이 세로로 스크롤될 만큼 길고, 아직 맨 위 근처이며, 아래에 볼 것이 남아 있을 때만 스크롤 유도 표시를 보인다.
 * 내릴 곳이 SCROLL_HINT_HIDE_AFTER 보다 짧은 화면에서도 끝에 닿으면 숨긴다.
 */
export function shouldShowScrollHint(
  scrollY: number,
  viewportHeight: number,
  documentHeight: number,
): boolean {
  if (viewportHeight <= 0) return false
  const isScrollable = documentHeight - viewportHeight > MIN_SCROLLABLE
  const hasMoreBelow = documentHeight - viewportHeight - scrollY > END_SLACK
  return isScrollable && hasMoreBelow && scrollY <= SCROLL_HINT_HIDE_AFTER
}

/** 글을 넣는 중으로 보는 칸. 여기에 초점이 있으면 표시를 숨긴다. */
export const TEXT_ENTRY_SELECTOR =
  'input:not([type="checkbox"], [type="radio"], [type="button"], [type="submit"], [type="file"]), textarea, select, [contenteditable="true"]'

/** 표시 아래에 있으면 클릭을 가로채면 안 되는 조작 요소 */
const CONTROL_SELECTOR =
  'a[href], button, input, select, textarea, label, summary, [role="button"], [role="tab"], [contenteditable="true"]'

/**
 * 표시 자리(가운데와 상하좌우) 아래에 조작 요소가 있는지 본다.
 * elementAt 은 그 좌표에서 표시를 뺀 맨 위 요소를 돌려준다.
 */
export function coversControl(
  centerX: number,
  centerY: number,
  reach: number,
  elementAt: (x: number, y: number) => Element | null,
): boolean {
  const points = [
    [0, 0],
    [-reach, 0],
    [reach, 0],
    [0, -reach],
    [0, reach],
  ]
  return points.some(([dx, dy]) =>
    Boolean(elementAt(centerX + dx, centerY + dy)?.closest(CONTROL_SELECTOR)),
  )
}
