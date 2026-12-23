/** 경험 기록 목록의 필터. 입력칸 값이라 모두 문자열이고, 빈 문자열은 "조건 없음"이다. */
export interface ExperienceFilters {
  from: string
  to: string
  type: string
  competencyId: string
  jobRoleId: string
  keyword: string
}
