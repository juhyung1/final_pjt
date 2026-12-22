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

/**
 * 구간들의 화면 위쪽 기준 위치(tops, 위에서부터)에서 아직 도착하지 않은 첫 구간의 번호. 없으면 -1.
 * 구간 윗부분이 화면의 40% 위로 올라오면 도착한 것으로 본다.
 */
export function nextStop(tops: number[], viewportHeight: number): number {
  return tops.findIndex((top) => top > viewportHeight * 0.4)
}

/** 글을 넣는 중으로 보는 칸. 여기에 초점이 있으면 표시를 숨긴다. */
export const TEXT_ENTRY_SELECTOR =
  'input:not([type="checkbox"], [type="radio"], [type="button"], [type="submit"], [type="file"]), textarea, select, [contenteditable="true"]'
