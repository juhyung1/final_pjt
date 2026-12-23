import type { CompetencyOption } from '@/types/experience'

/** 직무 하나와 그 직무에 이어진 역량 id 들. */
export interface RoleCompetencies {
  id: number
  name: string
  competencyIds: ReadonlySet<number>
}

/** 역량 고르기의 탭 하나. */
export interface CompetencyGroup {
  key: string
  title: string
  items: CompetencyOption[]
}

export const OTHER_GROUP_TITLE = '그 밖'

/**
 * 고를 수 있는 역량을 직무 탭으로 나눈다. 탭은 한 번에 하나만 보이므로 여러 직무에 이어진 역량은 그 직무 탭마다 모두 넣는다.
 * 어느 직무에도 없는 역량이 있을 때만 마지막에 "그 밖" 탭을 둔다. 다 골라서 비게 된 직무 탭도 자리를 지킨다.
 * 직무 정보가 없으면(불러오지 못함) 빈 배열이고, 호출하는 쪽이 탭 없이 보여 준다. options 의 순서는 그대로 지킨다.
 */
export function groupCompetencies(
  options: CompetencyOption[],
  roles: RoleCompetencies[],
): CompetencyGroup[] {
  if (!roles.length) return []
  const groups = roles.map((role) => ({
    key: `role-${role.id}`,
    title: role.name,
    items: options.filter((o) => role.competencyIds.has(o.id)),
  }))
  const rest = options.filter((o) => !roles.some((role) => role.competencyIds.has(o.id)))
  return rest.length ? [...groups, { key: 'other', title: OTHER_GROUP_TITLE, items: rest }] : groups
}

/**
 * 보일 탭: 직접 고른 탭이 있으면 그 탭, 아니면 원하는 직무 순서대로 찾고, 없으면 첫 탭.
 * 고른 탭이 사라졌으면("그 밖"의 마지막 역량을 더했을 때) 고르지 않은 것으로 본다.
 */
export function activeTabKey(
  groups: CompetencyGroup[],
  preferredRoleIds: number[],
  chosen: string | null = null,
): string {
  const keys = [chosen, ...preferredRoleIds.map((id) => `role-${id}`)]
  return keys.find((key) => groups.some((g) => g.key === key)) ?? groups[0]?.key ?? ''
}
