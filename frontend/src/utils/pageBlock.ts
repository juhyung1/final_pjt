/** 한 줄에 보이는 쪽 번호 개수. */
export const PAGE_BLOCK_SIZE = 5

export interface PageBlock {
  /** 지금 묶음의 쪽들(0부터) */
  pages: number[]
  /** ‹ 로 갈 쪽: 이전 묶음의 마지막 쪽. 첫 묶음이면 null */
  prev: number | null
  /** › 로 갈 쪽: 다음 묶음의 첫 쪽. 마지막 묶음이면 null */
  next: number | null
}

/**
 * 쪽 번호를 5개씩 묶는다(1~5 다음은 6~10). page 는 0부터, 범위를 벗어나면 가까운 끝 쪽으로 본다.
 * 예: page 6·totalPages 12 → pages [5..9](화면 6~10), prev 4(화면 5), next 10(화면 11).
 */
export function pageBlock(page: number, totalPages: number, size = PAGE_BLOCK_SIZE): PageBlock {
  if (totalPages <= 0) return { pages: [], prev: null, next: null }
  const current = Math.min(Math.max(page, 0), totalPages - 1)
  const first = Math.floor(current / size) * size
  const last = Math.min(totalPages - 1, first + size - 1)
  return {
    pages: Array.from({ length: last - first + 1 }, (_, i) => first + i),
    prev: first > 0 ? first - 1 : null,
    next: last < totalPages - 1 ? last + 1 : null,
  }
}
