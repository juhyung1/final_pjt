// 공고 검색 화면용 순수 함수(Vue 와 무관). node 테스트로 확인한다.
import type { PostingFilters, SkillOption } from '@/features/posting/types/view'
import type { JobRole } from '@/types/jobRole'
import type { Requirement } from '@/types/posting'

export interface ConditionChip {
  key: string
  text: string
}

// 경력 조건 글자(api/postings 의 CAREER_CONDITIONS 와 같다. 이 파일을 node 테스트에서 바로 가져오려고 따로 둔다)
const CAREER_LABELS = { NEWCOMER: '신입', EXPERIENCED: '경력' } as const

/** 고를 수 있는 기술 수(Figma 필터는 칩 여러 개). 서버 조건은 첫 번째 기술 하나만 쓴다((B) 여러 기술 선택). */
export const SKILL_LIMIT = 5

const asList = (value: unknown): string[] =>
  (Array.isArray(value) ? value : [value]).filter(
    (item): item is string => typeof item === 'string',
  )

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

const REQUIREMENT_SUFFIX = { REQUIRED: ' 필수', PREFERRED: ' 우대', '': '' } as const

/** 결과 머리 줄에 칩으로 보여 줄 지금 조건("백엔드", "Java 필수" …). 비어 있으면 칩이 없다. */
export function conditionChips(filters: PostingFilters, roles: JobRole[]): ConditionChip[] {
  const chips: ConditionChip[] = []
  if (filters.keyword) chips.push({ key: 'keyword', text: `"${filters.keyword}"` })
  const role = roles.find((r) => String(r.id) === filters.jobRoleId)
  if (role) chips.push({ key: 'role', text: role.name })
  // 필수/우대 구분은 서버에 실제로 보내는 첫 번째 기술에만 붙는다.
  filters.skills.forEach((skill, index) => {
    const name = skill.name || `기술 ${skill.id}`
    const suffix = index === 0 ? REQUIREMENT_SUFFIX[filters.requirementType] : ''
    chips.push({ key: `skill-${skill.id}`, text: `${name}${suffix}` })
  })
  if (filters.competencyId) {
    chips.push({ key: 'competency', text: `역량: ${filters.competencyName || '선택한 역량'}` })
  }
  if (filters.career) chips.push({ key: 'career', text: CAREER_LABELS[filters.career] })
  if (filters.gapOnly) chips.push({ key: 'gap', text: '내 공백 역량' })
  if (filters.includeExpired) chips.push({ key: 'expired', text: '마감 포함' })
  return chips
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
