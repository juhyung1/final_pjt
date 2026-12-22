// 공고·직무 화면 안에서만 쓰는 화면용 타입.
import type { CareerCondition, PostingSortValue, RequirementType } from '@/types/posting'

/** 고른 기술 한 개. id 는 숫자 문자열이다. */
export interface SkillOption {
  id: string
  name: string
}

/** 공고 검색 조건. 주소 쿼리를 읽어 정리한 값이라 모두 문자열이거나 참거짓이다(없으면 빈 문자열). */
export interface PostingFilters {
  keyword: string
  jobRoleId: string
  /** 고른 기술 전부(칩으로 보인다, 최대 SKILL_LIMIT 개). 서버에는 모두 보내고, 모두 요구하는 공고만 나온다. skillId·skillName 은 이 중 첫 번째다. */
  skills: SkillOption[]
  skillId: string
  skillName: string
  /** 고른 요구 종류. 둘 다 고르면 필수·우대를 모두 포함한다. 비어 있으면 거르지 않는다. */
  requirementType: Extract<RequirementType, 'REQUIRED' | 'PREFERRED'>[]
  competencyId: string
  competencyName: string
  career: Exclude<CareerCondition, 'ANY'> | ''
  gapOnly: boolean
  includeExpired: boolean
  /** 상시 채용(마감일 없음) 공고만 */
  alwaysOpen: boolean
  sort: PostingSortValue
}

/** 관심 공고 화면의 탭. */
export type ScrapTab = 'scraps' | 'applications'

/** 하트로 저장·취소할 공고. id 는 kind 에 따라 등록 공고 번호 또는 실시간 공공기관 공고 번호다. */
export interface ScrapTarget {
  kind: 'posted' | 'live'
  id: number
  /** 저장한 관심 공고의 id. 저장 안 했으면 null. */
  scrapId: number | null
}
