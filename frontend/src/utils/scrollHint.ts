/** 본문이 이 높이(px) 안으로 남으면 다 본 것으로 본다(끝의 얇은 여백·화면 배율의 소수 픽셀). */
const CONTENT_END_SLACK = 8
/** 더 내려갈 거리가 이 안(px)이면 끝이다. */
const END_SLACK = 2

/**
 * 마지막 본문이 아직 화면 아래로 더 있을 때만 스크롤 유도 표시를 보인다. 스크롤 위치는 따지지 않으며, 푸터나 빈 여백만 남으면 숨긴다.
 * contentBottom 은 마지막 본문의 아래끝, visibleBottom 은 탭바에 가려지지 않고 보이는 아래끝(둘 다 화면 위 기준 px),
 * remainingScroll 은 더 내려갈 수 있는 거리다.
 */
export function shouldShowScrollHint(
  contentBottom: number,
  visibleBottom: number,
  remainingScroll: number,
): boolean {
  if (visibleBottom <= 0) return false
  return contentBottom - visibleBottom > CONTENT_END_SLACK && remainingScroll > END_SLACK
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
