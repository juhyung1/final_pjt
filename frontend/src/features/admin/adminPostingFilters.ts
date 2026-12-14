import type { AdminPostingDeadlineStatus, AdminPostingFilters } from '@/types/admin'

// A-01 공고 목록의 검색·필터. 값은 주소 쿼리(keyword·jobRoleId·deadlineStatus)에 두고, 이 파일은 주소 ↔ 값 변환만 맡는다.
export const POSTING_KEYWORD_MAX = 50

export const DEADLINE_STATUS_OPTIONS: { value: AdminPostingDeadlineStatus; label: string }[] = [
  { value: 'OPEN', label: '진행 중' },
  { value: 'CLOSED', label: '마감' },
  { value: 'ALWAYS', label: '상시 채용' },
]

const STATUS_VALUES = new Set<string>(DEADLINE_STATUS_OPTIONS.map((option) => option.value))
const one = (value: unknown): string => (typeof value === 'string' ? value : '')

/** 주소 쿼리 → 필터. 알 수 없는 값(직접 고친 주소)은 조건 없음으로 본다. */
export function parseFilters(query: Record<string, unknown>): AdminPostingFilters {
  const roleId = Number.parseInt(one(query.jobRoleId), 10)
  const status = one(query.deadlineStatus)
  return {
    keyword: one(query.keyword).trim().slice(0, POSTING_KEYWORD_MAX),
    jobRoleId: Number.isInteger(roleId) && roleId > 0 ? roleId : null,
    deadlineStatus: STATUS_VALUES.has(status) ? (status as AdminPostingDeadlineStatus) : '',
  }
}

/** 필터 → 주소 쿼리. 비어 있는 조건은 넣지 않는다. */
export function filtersToQuery(filters: AdminPostingFilters): Record<string, string> {
  const query: Record<string, string> = {}
  if (filters.keyword) query.keyword = filters.keyword
  if (filters.jobRoleId) query.jobRoleId = String(filters.jobRoleId)
  if (filters.deadlineStatus) query.deadlineStatus = filters.deadlineStatus
  return query
}

export function hasFilters(filters: AdminPostingFilters): boolean {
  return Boolean(filters.keyword || filters.jobRoleId || filters.deadlineStatus)
}
