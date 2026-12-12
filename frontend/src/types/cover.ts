// S-35 자소서 초안(C1, COVER_DRAFT)·첨삭(C2, COVER_REVIEW) 타입. 근거: CoverRequests.java(요청 문항·한도), AI 작업 결과(POST /ai-jobs).
import type { HelperRef, RawHelperRef } from './posting'

/** 요청 문항. text 는 첨삭에서만 보낸다. 입력 중에는 limit 이 빈 칸일 수 있어 number | string 이다. */
export interface CoverQuestionInput {
  question: string
  limit: number | string
  text: string
}

/** 서버로 보내는 문항(앞뒤 공백을 뗀 값). 초안은 text 를 보내지 않는다. */
export interface CoverRequestQuestion {
  question: string
  limit: number
  text?: string
}

/** 초안 요청 feature 값. */
export interface CoverFeatures {
  draft: 'COVER_DRAFT'
  review: 'COVER_REVIEW'
}

export type CoverFeature = CoverFeatures[keyof CoverFeatures]

// ---- 초안 결과 ----
export interface RawCoverParagraph {
  text?: string | null
  experiences?: RawHelperRef[] | null
  requirements?: RawHelperRef[] | null
  grounded?: boolean | null
  unsupportedSkills?: string[] | null
}

export interface RawCoverDraftAnswer {
  no?: number
  question?: string | null
  limit?: number | string | null
  charCount?: number | null
  paragraphs?: RawCoverParagraph[] | null
}

export interface RawCoverDraft {
  postingId?: number | null
  answers?: RawCoverDraftAnswer[] | null
}

export interface CoverParagraph {
  text: string
  experiences: HelperRef[]
  requirements: HelperRef[]
  /** 경험 근거가 있는 문단인지. 없으면 화면이 확인하라는 안내를 보인다. */
  grounded: boolean
  /** 문단에 썼지만 인용한 경험 기록에는 없는 공고 기술 이름(서버가 채운다). */
  unsupportedSkills: string[]
}

export interface CoverDraftAnswer {
  no: number
  question: string
  limit: number
  charCount: number
  /** 글자 수가 한도를 넘은 만큼. 넘지 않으면 0. */
  overBy: number
  paragraphs: CoverParagraph[]
}

export interface CoverDraft {
  answers: CoverDraftAnswer[]
}

// ---- 첨삭 결과 ----
export interface RawCoverMissing {
  requirementId: number
  name?: string | null
  competencyName?: string | null
  requirementType?: string | null
  hasExperience?: boolean
  sentence?: string | null
}

export interface RawCoverClaim {
  quote?: string | null
  reason?: string | null
  experiences?: RawHelperRef[] | null
}

export interface RawCoverReviewAnswer {
  no?: number
  question?: string | null
  text?: string | null
  limit?: number | string | null
  charCount?: number | string | null
  claims?: RawCoverClaim[] | null
  suggestions?: (string | null)[] | null
  suggestionEdits?: ({ quote?: string | null; text?: string | null } | null)[] | null
}

export interface RawCoverReview {
  postingId?: number | null
  missing?: RawCoverMissing[] | null
  answers?: RawCoverReviewAnswer[] | null
}

export interface CoverMissing {
  requirementId: number
  name: string
  competencyName: string
  requirementType: string
  hasExperience: boolean
  sentence: string
}

export interface CoverClaim {
  quote: string
  reason: string
  experiences: HelperRef[]
}

export interface CoverReviewAnswer {
  no: number
  question: string
  text: string
  limit: number
  charCount: number
  overBy: number
  claims: CoverClaim[]
  suggestions: CoverSuggestion[]
}

export interface CoverSuggestion {
  quote: string
  text: string
}

export interface CoverReview {
  missing: CoverMissing[]
  answers: CoverReviewAnswer[]
}

/** 오류 코드별 문구를 고르는 데 쓰는 오류 값. ApiError·AiJobError 가 이 모양을 만족한다. */
export interface CoverError {
  code?: string
  message?: string
}
