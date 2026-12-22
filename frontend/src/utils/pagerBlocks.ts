// 페이지 번호를 blockSize 개씩 묶어 보이는 계산. 쪽은 0 부터 시작한다(BasePager 와 같다).
export interface PagerBlock {
  // 보이는 쪽 번호들(0 부터). 현재 쪽이 속한 묶음이다.
  pages: number[]
  // ‹ 로 갈 쪽. 이전 묶음의 첫 쪽이고, 묶음이 하나뿐이면 바로 앞 쪽이다. 갈 곳이 없으면 null.
  prev: number | null
  // › 로 갈 쪽. 다음 묶음의 첫 쪽이고, 묶음이 하나뿐이면 바로 뒤 쪽이다. 갈 곳이 없으면 null.
  next: number | null
}

export function pagerBlock(page: number, totalPages: number, blockSize: number): PagerBlock {
  const size = Math.max(1, Math.floor(blockSize))
  const total = Math.max(0, Math.floor(totalPages))
  if (total === 0) return { pages: [], prev: null, next: null }
  const current = Math.min(Math.max(0, Math.floor(page)), total - 1)
  const first = Math.floor(current / size) * size
  const last = Math.min(total - 1, first + size - 1)
  const pages = Array.from({ length: last - first + 1 }, (_, i) => first + i)
  if (total <= size) {
    return {
      pages,
      prev: current > 0 ? current - 1 : null,
      next: current + 1 < total ? current + 1 : null,
    }
  }
  return {
    pages,
    prev: first > 0 ? first - size : null,
    next: last + 1 < total ? last + 1 : null,
  }
}
