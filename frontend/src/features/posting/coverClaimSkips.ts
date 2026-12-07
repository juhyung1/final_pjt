// S-32 "넘기기"(claims)와 "무시"(suggestions): 받은 목록마다 따로 기억한다. 다시 받은 결과는 배열이 새로 만들어지므로
// 이전 결과에서 넘긴 번호가 새 결과의 같은 번호 카드를 가리지 않는다. 화면 상태일 뿐이라 새로고침하면 사라진다.
export interface ClaimSkips<T = unknown> {
  /** 넘기기를 누른 목록. 지금 목록과 다르면 기록은 무효다 */
  source: readonly T[] | null
  indexes: number[]
}

export const NO_SKIPS: ClaimSkips<never> = { source: null, indexes: [] }

/** 지금 목록에서 넘긴 카드 번호. 다른 목록에서 넘긴 기록은 빈 목록으로 본다. */
export function skippedIndexes<T>(state: ClaimSkips<T>, items: readonly T[]): number[] {
  return state.source === items ? state.indexes : []
}

/** 지금 목록의 index 번째 카드를 넘긴 새 상태를 돌려준다. */
export function skipClaim<T>(state: ClaimSkips<T>, items: readonly T[], index: number): ClaimSkips<T> {
  const current = skippedIndexes(state, items)
  return { source: items, indexes: current.includes(index) ? current : [...current, index] }
}
