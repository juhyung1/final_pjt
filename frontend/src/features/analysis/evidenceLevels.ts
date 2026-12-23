import type { EvidenceItem } from '@/types/analysis'
import type { JobRoleCompetency } from '@/types/jobRole'

export interface CompetencyLevelRow {
  competencyId: number
  name: string
  /** 근거 경험에 표시한 수준 중 가장 높은 값. 0 없음 · 1 도움받아 함 · 2 혼자 함 */
  level: number
}

/** 직무 핵심 역량마다, 근거 경험에 표시한 참여 수준 중 가장 높은 값을 고른다(분석 화면 레이더). */
export function competencyLevels(
  core: JobRoleCompetency[],
  items: Pick<EvidenceItem, 'tags'>[],
): CompetencyLevelRow[] {
  const best = new Map<number, number>()
  for (const tag of items.flatMap((item) => item.tags)) {
    if (tag.competencyId === undefined) continue
    best.set(tag.competencyId, Math.max(best.get(tag.competencyId) ?? 0, tag.level ?? 1))
  }
  return core.flatMap(({ competencyId, name }) =>
    typeof competencyId === 'number'
      ? [{ competencyId, name, level: best.get(competencyId) ?? 0 }]
      : [],
  )
}
