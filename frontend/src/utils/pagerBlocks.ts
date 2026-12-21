// 페이지 번호를 blockSize 개씩 묶어 보이는 계산. 쪽은 0 부터 시작한다(BasePager 와 같다).
export interface PagerBlock {
  // 보이는 쪽 번호들(0 부터). 현재 쪽이 속한 묶음이다.
  pages: number[]
  // 이전 묶음의 첫 쪽. 첫 묶음이면 null.
  prev: number | null
  // 다음 묶음의 첫 쪽. 마지막 묶음이면 null.
  next: number | null
}

export function pagerBlock(page: number, totalPages: number, blockSize: number): PagerBlock {
  const size = Math.max(1, Math.floor(blockSize))
  const total = Math.max(0, Math.floor(totalPages))
  if (total === 0) return { pages: [], prev: null, next: null }
  const current = Math.min(Math.max(0, Math.floor(page)), total - 1)
  const first = Math.floor(current / size) * size
  const last = Math.min(total - 1, first + size - 1)
  return {
    pages: Array.from({ length: last - first + 1 }, (_, i) => first + i),
    prev: first > 0 ? first - size : null,
    next: last + 1 < total ? last + 1 : null,
  }
}
