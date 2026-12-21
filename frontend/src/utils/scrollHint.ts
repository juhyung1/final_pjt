/** 이 거리(px)보다 많이 내려오면 스크롤 유도 표시를 숨긴다. */
export const SCROLL_HINT_HIDE_AFTER = 80
/** 내릴 곳이 이 높이(px) 넘게 남아 있어야 "스크롤할 수 있는 화면"으로 본다. */
const MIN_SCROLLABLE = 24

/** 화면이 세로로 스크롤될 만큼 길고, 아직 맨 위 근처일 때만 스크롤 유도 표시를 보인다. */
export function shouldShowScrollHint(
  scrollY: number,
  viewportHeight: number,
  documentHeight: number,
): boolean {
  if (viewportHeight <= 0) return false
  const isScrollable = documentHeight - viewportHeight > MIN_SCROLLABLE
  return isScrollable && scrollY <= SCROLL_HINT_HIDE_AFTER
}
