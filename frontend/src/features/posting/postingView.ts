// 공고 검색 화면용 순수 함수(Vue 와 무관). node 테스트로 확인한다.
import type { PostingFilters } from '@/features/posting/types/view'
import type { JobRole } from '@/types/jobRole'
import type { Requirement } from '@/types/posting'

export interface ConditionChip {
  key: string
  text: string
}

// 경력 조건 글자(api/postings 의 CAREER_CONDITIONS 와 같다. 이 파일을 node 테스트에서 바로 가져오려고 따로 둔다)
const CAREER_LABELS = { NEWCOMER: '신입', EXPERIENCED: '경력' } as const

const REQUIREMENT_SUFFIX = { REQUIRED: ' 필수', PREFERRED: ' 우대', '': '' } as const

/** 결과 머리 줄에 칩으로 보여 줄 지금 조건("백엔드", "Java 필수" …). 비어 있으면 칩이 없다. */
export function conditionChips(filters: PostingFilters, roles: JobRole[]): ConditionChip[] {
  const chips: ConditionChip[] = []
  if (filters.keyword) chips.push({ key: 'keyword', text: `"${filters.keyword}"` })
  const role = roles.find((r) => String(r.id) === filters.jobRoleId)
  if (role) chips.push({ key: 'role', text: role.name })
  if (filters.skillId) {
    const skill = filters.skillName || `기술 ${filters.skillId}`
    chips.push({ key: 'skill', text: `${skill}${REQUIREMENT_SUFFIX[filters.requirementType]}` })
  }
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
