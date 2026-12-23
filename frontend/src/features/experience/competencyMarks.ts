// 역량 칩을 직무별 색으로 칠하는 순수 계산. 직무 순서(서버가 주는 순서)대로 색을 하나씩 준다.
import type { CompetencyMark, RoleTone } from '@/types/experience'
import type { RoleCompetencies } from '@/utils/competencyGroups'

// 빨강(danger)은 오류로 읽혀서 쓰지 않는다. 색이 모자라면(직무가 더 늘면) 남은 직무는 칠하지 않는다.
const ROLE_TONES: RoleTone[] = ['primary', 'mint', 'notice', 'purple']
export const SHARED_LABEL = '공통'

const roleMark = (roles: RoleCompetencies[], index: number): CompetencyMark | null => {
  const tone = ROLE_TONES[index]
  const role = roles[index]
  return tone && role ? { tone, label: role.name } : null
}

/** 역량 id → 칩 색과 직무 이름. 여러 직무에 속하면 회색 "공통: 백엔드·QA"이고, 어느 직무에도 없으면 넣지 않는다. */
export function competencyMarks(roles: RoleCompetencies[]): Map<number, CompetencyMark> {
  const owners = new Map<number, number[]>()
  roles.forEach((role, index) =>
    role.competencyIds.forEach((id) => owners.set(id, [...(owners.get(id) ?? []), index])),
  )
  const marks = new Map<number, CompetencyMark>()
  for (const [id, indexes] of owners) {
    const names = indexes.map((i) => roles[i]?.name ?? '').join('·')
    const mark: CompetencyMark | null =
      indexes.length > 1
        ? { tone: 'neutral', label: `${SHARED_LABEL}: ${names}` }
        : roleMark(roles, indexes[0] ?? -1)
    if (mark) marks.set(id, mark)
  }
  return marks
}

/** 범례: 직무마다 한 칸, 여러 직무에 속한 역량이 있으면 끝에 "공통". */
export function competencyLegend(roles: RoleCompetencies[]): CompetencyMark[] {
  const items = roles.flatMap((_, index) => roleMark(roles, index) ?? [])
  const ids = roles.flatMap((role) => [...role.competencyIds])
  if (new Set(ids).size < ids.length) items.push({ tone: 'neutral', label: SHARED_LABEL })
  return items
}
