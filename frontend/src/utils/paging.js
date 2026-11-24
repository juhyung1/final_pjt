/**
 * 목록 페이지 번호 (?page=) 처리
 * 서버는 page 1~10000만 받는다 (docs/api-contract.md 0장)
 */
export const MAX_PAGE = 10000

/** ?page= 값 → 1~MAX_PAGE 정수 (숫자가 아니면 1, 너무 크면 MAX_PAGE) */
export function pageFromQuery(value) {
  const n = Number(value)
  if (!Number.isInteger(n) || n < 1) return 1
  return Math.min(n, MAX_PAGE)
}

/**
 * 범위를 넘은 페이지면 마지막 페이지 번호, 아니면 null.
 * 항목이 0개인데 전체 개수는 있는 경우 (2페이지의 마지막 글을 지우고 뒤로 가기, 예전 링크 등).
 * 그대로 두면 '글이 없어요'처럼 보이고 페이지 버튼도 없어 돌아갈 길이 없다.
 */
export function overflowLastPage(res, page, size) {
  if (!res || page <= 1 || res.items.length > 0 || res.totalCount === 0) return null
  return Math.max(1, Math.ceil(res.totalCount / size))
}

/** 마지막 페이지로 주소만 바꾼다 (뒤로 가기 기록을 남기지 않음) */
export function replacePage(router, route, page) {
  return router.replace({ query: { ...route.query, page: page === 1 ? undefined : page } })
}
