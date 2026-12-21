// 공고 검색 화면용 순수 함수(Vue 와 무관). node 테스트로 확인한다.
import type { PostingFilters, SkillOption } from '@/features/posting/types/view'
import type { JobRole } from '@/types/jobRole'
import type { PostingListParams, Requirement } from '@/types/posting'

export interface ConditionChip {
  key: string
  text: string
}

// 경력 조건 글자(api/postings 의 CAREER_CONDITIONS 와 같다. 이 파일을 node 테스트에서 바로 가져오려고 따로 둔다)
const CAREER_LABELS = { NEWCOMER: '신입', EXPERIENCED: '경력' } as const

/** 고를 수 있는 기술 수(Figma 필터는 칩 여러 개). 서버가 받는 한도(10)보다 작다. */
export const SKILL_LIMIT = 5

const asList = (value: unknown): string[] =>
  (Array.isArray(value) ? value : [value]).filter(
    (item): item is string => typeof item === 'string',
  )

/**
 * 검색 조건을 GET /postings 쿼리로 바꾼다. 기술은 고른 것을 모두 보내고(서버가 모두 요구하는 공고만 남긴다),
 * 필수/우대는 기술이 있을 때만 보낸다. 기본값(마감 임박순·꺼진 체크)은 보내지 않는다.
 */
export function toPostingParams(
  filters: PostingFilters,
  page: number,
  size: number,
): PostingListParams {
  const skillId = filters.skills.map((skill) => skill.id)
  return {
    jobRoleId: filters.jobRoleId,
    keyword: filters.keyword,
    skillId: skillId.length ? skillId : undefined,
    competencyId: filters.competencyId,
    requirementType: skillId.length && filters.requirementType.length ? filters.requirementType : undefined,
    career: filters.career,
    gapOnly: filters.gapOnly ? true : undefined,
    includeExpired: filters.includeExpired ? true : undefined,
    alwaysOpen: filters.alwaysOpen ? true : undefined,
    sort: filters.sort === 'deadline' ? undefined : filters.sort,
    page,
    size,
  }
}

/** 주소 쿼리의 skillId·skillName(문자열 또는 배열)을 칩 목록으로. 숫자가 아닌 id 와 같은 id 는 버린다. */
export function parseSkills(ids: unknown, names: unknown): SkillOption[] {
  const nameList = asList(names)
  const skills: SkillOption[] = []
  asList(ids).forEach((id, index) => {
    if (/^\d+$/.test(id) && !skills.some((skill) => skill.id === id) && skills.length < SKILL_LIMIT)
      skills.push({ id, name: nameList[index] ?? '' })
  })
  return skills
}

/** 기술을 더한다. 이미 있거나 가득 찼으면 그대로. */
export function addSkill(skills: SkillOption[], skill: SkillOption): SkillOption[] {
  if (skills.some((item) => item.id === skill.id) || skills.length >= SKILL_LIMIT) return skills
  return [...skills, skill]
}

export const removeSkill = (skills: SkillOption[], id: string): SkillOption[] =>
  skills.filter((skill) => skill.id !== id)

const REQUIREMENT_SUFFIX = { REQUIRED: '필수', PREFERRED: '우대' } as const
const requirementSuffix = (types: PostingFilters['requirementType']) =>
  types.length ? ` ${types.map((type) => REQUIREMENT_SUFFIX[type]).join('·')}` : ''

/** 결과 머리 줄에 칩으로 보여 줄 지금 조건("백엔드", "Java 필수" …). 비어 있으면 칩이 없다. */
export function conditionChips(filters: PostingFilters, roles: JobRole[]): ConditionChip[] {
  const chips: ConditionChip[] = []
  if (filters.keyword) chips.push({ key: 'keyword', text: `"${filters.keyword}"` })
  const role = roles.find((r) => String(r.id) === filters.jobRoleId)
  if (role) chips.push({ key: 'role', text: role.name })
  // 필수/우대 구분은 서버가 기술마다 적용하므로 칩마다 붙는다.
  for (const skill of filters.skills) {
    const name = skill.name || `기술 ${skill.id}`
    chips.push({
      key: `skill-${skill.id}`,
      text: `${name}${requirementSuffix(filters.requirementType)}`,
    })
  }
  if (filters.competencyId) {
    chips.push({ key: 'competency', text: `역량: ${filters.competencyName || '선택한 역량'}` })
  }
  if (filters.career) chips.push({ key: 'career', text: CAREER_LABELS[filters.career] })
  if (filters.gapOnly) chips.push({ key: 'gap', text: '내 공백 역량' })
  if (filters.includeExpired) chips.push({ key: 'expired', text: '마감 포함' })
  if (filters.alwaysOpen) chips.push({ key: 'always', text: '상시채용' })
  return chips
}

/**
 * 조건 칩 하나를 뺄 때 주소 쿼리에 적용할 변경(setQuery 의 patch). 빈 문자열은 그 키를 지운다.
 * 기술 칩(skill-<id>)은 같은 순서의 skillId·skillName 반복 키라 id 하나만 빼야 해서 여기서 다루지 않고 null 을 돌려준다.
 */
export function chipRemovalPatch(key: string): Record<string, string> | null {
  switch (key) {
    case 'keyword':
      return { keyword: '' }
    case 'role':
      return { jobRoleId: '' }
    case 'competency':
      return { competencyId: '', competencyName: '' }
    case 'career':
      return { career: '' }
    case 'gap':
      return { gapOnly: '' }
    case 'expired':
      return { includeExpired: '' }
    case 'always':
      return { alwaysOpen: '' }
    default:
      return null
  }
}

/** "전체 해제": 지금 보이는 모든 조건 칩을 한 번에 지우는 변경. 정렬은 조건이 아니라서 그대로 둔다. */
export function clearAllChipsPatch(chips: ConditionChip[]): Record<string, string | string[]> {
  const patch: Record<string, string | string[]> = {}
  for (const chip of chips) {
    if (chip.key.startsWith('skill-')) {
      patch.skillId = []
      patch.skillName = []
      patch.requirementType = []
    } else Object.assign(patch, chipRemovalPatch(chip.key))
  }
  return patch
}

export interface RequirementGroup {
  type: 'REQUIRED' | 'PREFERRED' | 'UNSPECIFIED'
  label: string
  names: string[]
  rest: number
}

const GROUPS: { type: RequirementGroup['type']; label: string }[] = [
  { type: 'REQUIRED', label: '필수' },
  { type: 'PREFERRED', label: '우대' },
  { type: 'UNSPECIFIED', label: '요구' },
]

/** 카드의 요구 역량 줄: 필수 · 우대 · 요구(구분 없음) 순으로 묶고, 묶음마다 max 개까지만 보여 준다. */
export function requirementGroups(requirements: Requirement[], max = 3): RequirementGroup[] {
  return GROUPS.map(({ type, label }) => {
    const names = requirements.filter((r) => r.requirementType === type).map((r) => r.name)
    return { type, label, names: names.slice(0, max), rest: Math.max(0, names.length - max) }
  }).filter((g) => g.names.length > 0)
}
