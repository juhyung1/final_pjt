/** 저장된 스크롤 위치를 복원하려고 내용이 자리 잡길 기다리는 최대 시간(ms). 넘으면 있는 대로 복원한다. */
export const SCROLL_RESTORE_TIMEOUT = 1500
/** 화면 전환(페이드) 신호를 기다리는 최대 시간(ms). 같은 컴포넌트로 바뀌어 전환이 없을 때를 위한 안전 장치. */
export const ROUTE_READY_TIMEOUT = 600

/** 문서가 top 까지 스크롤할 만큼 길어졌는지. (스켈레톤이 실제 내용으로 바뀌어 높이가 늘었는지 본다) */
export function canScrollTo(scrollHeight: number, viewportHeight: number, top: number): boolean {
  return scrollHeight - viewportHeight >= top
}

/**
 * 이동 뒤 스크롤을 건드릴지 정한다.
 *  - 'restore'  뒤로·앞으로 가기로 저장된 위치가 있다
 *  - 'hash'     #해시 가 있다
 *  - 'keep'     같은 화면에서 쿼리만 바뀌었다(필터·페이지·탭): 읽던 자리를 유지한다
 *  - 'top'      그 밖의 새 화면: 맨 위로
 */
export function scrollPlan(
  toPath: string,
  fromPath: string,
  hash: string,
  hasSaved: boolean,
): 'restore' | 'hash' | 'keep' | 'top' {
  if (hasSaved) return 'restore'
  if (hash) return 'hash'
  if (toPath === fromPath) return 'keep'
  return 'top'
}
