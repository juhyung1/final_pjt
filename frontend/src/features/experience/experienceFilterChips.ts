// 경험 기록 목록 위에 보여 줄 "적용한 조건" 칩의 순수 계산. 칩 하나는 지울 필터 키(들)와 글자를 가진다.
import type { ExperienceFilters } from './types/list'

/** 서버(ExperienceService.MAX_KEYWORD)와 같은 검색어 길이. */
export const KEYWORD_MAX = 50

export interface ExperienceFilterChip {
  /** 칩 이름: 'period' 는 시작·끝 두 칸을 함께 지운다 */
  key: 'keyword' | 'jobRoleId' | 'period' | 'type' | 'competencyId'
  text: string
}

interface Options {
  types: { value: string; label: string }[]
  competencies: { id: number; name: string }[]
  roles: { id: number; name: string }[]
}

/** 비어 있지 않은 필터를 칩으로. 시작·끝은 하나의 "기간" 칩이다(한쪽만 있으면 "2026-12-01부터"·"2026-12-31까지"). */
export function experienceFilterChips(
  filters: ExperienceFilters,
  { types, competencies, roles }: Options,
): ExperienceFilterChip[] {
  const chips: ExperienceFilterChip[] = []
  if (filters.keyword) chips.push({ key: 'keyword', text: `검색: "${filters.keyword}"` })
  if (filters.jobRoleId) {
    const name = roles.find((r) => String(r.id) === filters.jobRoleId)?.name
    chips.push({ key: 'jobRoleId', text: `직무: ${name ?? '선택한 직무'}` })
  }
  if (filters.from || filters.to) {
    const text =
      filters.from && filters.to
        ? `${filters.from} ~ ${filters.to}`
        : filters.from
          ? `${filters.from}부터`
          : `${filters.to}까지`
    chips.push({ key: 'period', text })
  }
  if (filters.type) {
    chips.push({
      key: 'type',
      text: types.find((t) => t.value === filters.type)?.label ?? filters.type,
    })
  }
  if (filters.competencyId) {
    const name = competencies.find((c) => String(c.id) === filters.competencyId)?.name
    chips.push({ key: 'competencyId', text: `역량: ${name ?? '선택한 역량'}` })
  }
  return chips
}

/** "필터 (N)" 버튼의 수. 검색어와 직무는 필터 카드 밖에 늘 보여서 세지 않는다. */
export const panelFilterCount = (chips: ExperienceFilterChip[]) =>
  chips.filter((c) => c.key !== 'keyword' && c.key !== 'jobRoleId').length

/** 칩을 지운 뒤의 필터. 새 객체를 돌려주고 원본은 바꾸지 않는다. */
export function withoutChip(filters: ExperienceFilters, key: ExperienceFilterChip['key']) {
  return key === 'period' ? { ...filters, from: '', to: '' } : { ...filters, [key]: '' }
}
