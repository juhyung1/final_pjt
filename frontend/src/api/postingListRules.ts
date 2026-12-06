// S-19 공고 목록 화면 규칙(화면 밖에서 시험할 수 있게 따로 둔다).

export interface InterestRoleHintInput {
  sort: string
  isLoggedIn: boolean
  /** null = 아직 모름(불러오는 중이거나 실패) */
  interestRoleIds: number[] | null
}

/**
 * 추천순인데 관심 직무가 하나도 없으면 안내 문구를 보인다(관심 직무가 있는 공고를 먼저 보여 주는 정렬이라).
 * 관심 직무를 아직 모르면(null, 불러오는 중이거나 실패) 보이지 않는다.
 */
export function showInterestRoleHint({
  sort,
  isLoggedIn,
  interestRoleIds,
}: InterestRoleHintInput): boolean {
  return (
    sort === 'recommended' &&
    isLoggedIn &&
    Array.isArray(interestRoleIds) &&
    interestRoleIds.length === 0
  )
}
