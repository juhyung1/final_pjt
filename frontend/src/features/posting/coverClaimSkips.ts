import type { CoverClaim } from '@/types/cover'

// S-32 "넘기기": 첨삭 결과(claims)마다 따로 기억한다. 다시 받은 결과는 배열이 새로 만들어지므로
// 이전 결과에서 넘긴 번호가 새 결과의 같은 번호 카드를 가리지 않는다.
export interface ClaimSkips {
  /** 넘기기를 누른 결과. 지금 결과와 다르면 기록은 무효다 */
  source: readonly CoverClaim[] | null
  indexes: number[]
}

export const NO_SKIPS: ClaimSkips = { source: null, indexes: [] }

/** 지금 결과에서 넘긴 카드 번호. 다른 결과에서 넘긴 기록은 빈 목록으로 본다. */
export function skippedIndexes(state: ClaimSkips, claims: readonly CoverClaim[]): number[] {
  return state.source === claims ? state.indexes : []
}

/** 지금 결과의 index 번째 카드를 넘긴 새 상태를 돌려준다. */
export function skipClaim(
  state: ClaimSkips,
  claims: readonly CoverClaim[],
  index: number,
): ClaimSkips {
  const current = skippedIndexes(state, claims)
  return { source: claims, indexes: current.includes(index) ? current : [...current, index] }
}
