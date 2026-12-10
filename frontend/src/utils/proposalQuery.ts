/**
 * S-22 "이 역량 채우기" → S-12 실험 제안으로 넘기는 주소 쿼리.
 * 제안 요청(POST /ai-jobs EXPERIMENT)은 jobRoleId 만 받고 역량 칸이 없어서, 역량은 화면에 보여 주는 힌트로만 쓴다.
 * 이름 규칙은 공고 검색(S-19)이 받는 competencyId·competencyName 과 같다.
 */
export interface CompetencyHint {
  id: string
  name: string
}

const NAME_MAX = 40

const one = (value: unknown): string => (typeof value === 'string' ? value : '')

export function proposalQuery(
  jobRoleId: string | number,
  competency?: { id: string | number; name: string } | null,
): Record<string, string> {
  const query: Record<string, string> = { jobRoleId: String(jobRoleId) }
  const name = competency?.name.trim().slice(0, NAME_MAX) ?? ''
  if (competency && /^\d+$/.test(String(competency.id)) && name) {
    query.competencyId = String(competency.id)
    query.competencyName = name
  }
  return query
}

/** 주소에서 역량 힌트를 읽는다. id 가 숫자가 아니거나 이름이 비면 없는 것으로 본다. */
export function readCompetencyHint(query: Record<string, unknown>): CompetencyHint | null {
  const id = one(query.competencyId)
  const name = one(query.competencyName).trim().slice(0, NAME_MAX)
  return /^\d+$/.test(id) && name ? { id, name } : null
}
