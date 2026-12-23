import type { Gap, Requirement } from '@/types/posting'

export interface MatchRow {
  competencyId: number
  name: string
  matched: boolean
}

/**
 * 공고의 요구 역량이 내 경험 기록에 있는지(공고 상세 "내 기록 일치"). 같은 역량을 여러 번 요구해도 한 줄이다.
 * 있는지는 경험 공백 결과의 evidenced(근거 있는 역량)로 정한다. 역량과 이어지지 않은 요구(competencyId 없음)는 셀 수 없어 뺀다.
 */
export function matchRows(
  requirements: Pick<Requirement, 'competencyId' | 'competencyName' | 'name'>[],
  gap: Pick<Gap, 'evidenced'>,
): MatchRow[] {
  const mine = new Set(gap.evidenced.map((item) => item.competencyId))
  const rows = new Map<number, MatchRow>()
  for (const r of requirements) {
    if (r.competencyId === null || rows.has(r.competencyId)) continue
    rows.set(r.competencyId, {
      competencyId: r.competencyId,
      name: r.competencyName || r.name,
      matched: mine.has(r.competencyId),
    })
  }
  return [...rows.values()].sort((a, b) => Number(b.matched) - Number(a.matched))
}
