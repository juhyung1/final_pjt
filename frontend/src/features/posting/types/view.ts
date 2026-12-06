// 공고·직무 화면 안에서만 쓰는 화면용 타입.
import type { CareerCondition, PostingSortValue, RequirementType } from '@/types/posting'

/** 공고 검색 조건. 주소 쿼리를 읽어 정리한 값이라 모두 문자열이거나 참거짓이다(없으면 빈 문자열). */
export interface PostingFilters {
  keyword: string
  jobRoleId: string
  skillId: string
  skillName: string
  requirementType: Extract<RequirementType, 'REQUIRED' | 'PREFERRED'> | ''
  competencyId: string
  competencyName: string
  career: Exclude<CareerCondition, 'ANY'> | ''
  gapOnly: boolean
  includeExpired: boolean
  sort: PostingSortValue
}

/** 관심 공고 화면의 탭. */
export type ScrapTab = 'scraps' | 'applications'
