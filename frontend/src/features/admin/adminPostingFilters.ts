import type {
  AdminPostingDeadlineStatus,
  AdminPostingExtractStatus,
  AdminPostingFilters,
} from '@/types/admin'

// A-01 공고 목록의 검색·필터. 값은 주소 쿼리(keyword·jobRoleId·deadlineStatus·extractStatus)에 두고, 이 파일은 주소 ↔ 값 변환만 맡는다.
export const POSTING_KEYWORD_MAX = 50

export const DEADLINE_STATUS_OPTIONS: { value: AdminPostingDeadlineStatus; label: string }[] = [
  { value: 'OPEN', label: '진행 중' },
  { value: 'CLOSED', label: '마감' },
  { value: 'ALWAYS', label: '상시 채용' },
]

// 추출 전은 평가용 공고를 뺀다(평가용은 추출하지 않는다). 서버와 같은 기준이다.
export const EXTRACT_STATUS_OPTIONS: { value: AdminPostingExtractStatus; label: string }[] = [
  { value: 'NONE', label: '추출 전' },
  { value: 'RUNNING', label: '추출 중' },
  { value: 'FAILED', label: '실패' },
  { value: 'SUCCEEDED', label: '완료' },
]

const EXTRACT_VALUES = new Set<string>(EXTRACT_STATUS_OPTIONS.map((option) => option.value))
const STATUS_VALUES = new Set<string>(DEADLINE_STATUS_OPTIONS.map((option) => option.value))
const one = (value: unknown): string => (typeof value === 'string' ? value : '')

/** 주소 쿼리 → 필터. 알 수 없는 값(직접 고친 주소)은 조건 없음으로 본다. */
export function parseFilters(query: Record<string, unknown>): AdminPostingFilters {
  const roleId = Number.parseInt(one(query.jobRoleId), 10)
  const status = one(query.deadlineStatus)
  const extract = one(query.extractStatus)
  return {
    keyword: one(query.keyword).trim().slice(0, POSTING_KEYWORD_MAX),
    jobRoleId: Number.isInteger(roleId) && roleId > 0 ? roleId : null,
    deadlineStatus: STATUS_VALUES.has(status) ? (status as AdminPostingDeadlineStatus) : '',
    extractStatus: EXTRACT_VALUES.has(extract) ? (extract as AdminPostingExtractStatus) : '',
  }
}

/** 필터 → 주소 쿼리. 비어 있는 조건은 넣지 않는다. */
export function filtersToQuery(filters: AdminPostingFilters): Record<string, string> {
  const query: Record<string, string> = {}
  if (filters.keyword) query.keyword = filters.keyword
  if (filters.jobRoleId) query.jobRoleId = String(filters.jobRoleId)
  if (filters.deadlineStatus) query.deadlineStatus = filters.deadlineStatus
  if (filters.extractStatus) query.extractStatus = filters.extractStatus
  return query
}

export function hasFilters(filters: AdminPostingFilters): boolean {
  return Boolean(
    filters.keyword || filters.jobRoleId || filters.deadlineStatus || filters.extractStatus,
  )
}
