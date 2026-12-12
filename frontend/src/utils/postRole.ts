// 직무가 없는 글(jobRoleId null = 직무 무관)의 표시 문구와, 목록 주소 쿼리 jobRoleId 에 쓰는 "직무 무관만 보기" 값.
export const NO_ROLE_LABEL = '직무 무관'
export const NO_ROLE_QUERY = 'none'

/** 목록 쿼리의 jobRoleId('' · 숫자 · 'none')를 API 파라미터로 바꾼다. 'none' 은 noJobRole=true 로 보낸다. */
export function roleFilterParams(jobRoleId: string): { jobRoleId?: string; noJobRole?: true } {
  if (jobRoleId === NO_ROLE_QUERY) return { noJobRole: true }
  return jobRoleId ? { jobRoleId } : {}
}
