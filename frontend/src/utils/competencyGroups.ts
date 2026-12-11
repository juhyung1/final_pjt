import type { CompetencyOption } from '@/types/experience'

/** 직무 하나와 그 직무에 이어진 역량 id 들. */
export interface RoleCompetencies {
  id: number
  name: string
  competencyIds: ReadonlySet<number>
}

/** 역량 태그 고르기에서 한 묶음. title 이 머리글이다. */
export interface CompetencyGroup {
  key: string
  title: string
  items: CompetencyOption[]
}

export const OTHER_GROUP_TITLE = '그 밖의 역량'

/**
 * 고를 수 있는 역량을 직무별 묶음으로 나눈다. 관심 직무가 있으면 그 직무 묶음이 맨 앞이고 "(내 관심 직무)"가 붙는다.
 * 한 역량이 여러 직무에 이어져 있으면 먼저 나온 묶음에만 둔다(같은 태그가 두 번 보이지 않게). 어느 직무에도 없는 역량은 마지막 "그 밖의 역량"이다.
 * 직무 정보가 없으면(불러오지 못함) 묶지 않고 빈 배열을 돌려준다. 호출하는 쪽이 한 줄 목록으로 보여 준다.
 * options 의 순서는 그대로 지킨다.
 */
export function groupCompetencies(
  options: CompetencyOption[],
  roles: RoleCompetencies[],
  interestRoleId: number | string | null | undefined = null,
): CompetencyGroup[] {
  if (!roles.length || !options.length) return []
  const interest =
    interestRoleId === null || interestRoleId === undefined ? null : Number(interestRoleId)
  const ordered = [...roles].sort((a, b) => Number(b.id === interest) - Number(a.id === interest))
  const placed = new Set<number>()
  const groups: CompetencyGroup[] = []
  for (const role of ordered) {
    const items = options.filter((o) => role.competencyIds.has(o.id) && !placed.has(o.id))
    items.forEach((o) => placed.add(o.id))
    if (items.length)
      groups.push({
        key: `role-${role.id}`,
        title: role.id === interest ? `${role.name} (내 관심 직무)` : role.name,
        items,
      })
  }
  const rest = options.filter((o) => !placed.has(o.id))
  if (rest.length) groups.push({ key: 'other', title: OTHER_GROUP_TITLE, items: rest })
  return groups
}
