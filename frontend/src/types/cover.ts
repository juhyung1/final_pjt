// S-35 자소서 초안(C1, COVER_DRAFT)·첨삭(C2, COVER_REVIEW)·다시 쓰기(C3, COVER_REWRITE) 타입. 근거: CoverRequests.java(요청 문항·한도), AI 작업 결과(POST /ai-jobs).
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
  /** 다시 쓰기에서만 보내는 보완 답변 */
  answers?: CoverFollowUp[]
}

/** 첨삭의 보완 질문 하나와 내 답 */
export interface CoverFollowUp {
  key: string
  question: string
  answer: string
}

/** 초안 요청 feature 값. */
export interface CoverFeatures {
  draft: 'COVER_DRAFT'
  review: 'COVER_REVIEW'
  rewrite: 'COVER_REWRITE'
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

export interface RawCoverCheck {
  key?: string | null
  label?: string | null
  status?: string | null
  quote?: string | null
  comment?: string | null
  question?: string | null
  hint?: string | null
}

export interface RawCoverReviewAnswer {
  questionTypeLabel?: string | null
  checks?: (RawCoverCheck | null)[] | null
  material?: { experience?: RawHelperRef | null; reason?: string | null } | null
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

export type CoverCheckStatus = 'GOOD' | 'WEAK' | 'MISSING'

/** 구조 진단 항목 하나. 모자란 항목(WEAK·MISSING)에만 되묻는 질문이 있다. */
export interface CoverCheck {
  key: string
  label: string
  status: CoverCheckStatus
  quote: string
  comment: string
  question: string
  /** 답변 칸에 보이는, 무엇을 적으면 좋은지 */
  hint: string
}

/** 이 문항에 더 맞는 내 경험 */
export interface CoverMaterial {
  experience: HelperRef
  reason: string
}

export interface CoverReviewAnswer {
  /** 문항 유형 이름. 구조 진단이 없던 예전 결과면 빈 문자열 */
  questionType: string
  /** 예전 결과(cover-review-v3 이하)면 빈 배열 */
  checks: CoverCheck[]
  material: CoverMaterial | null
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

// ---- 다시 쓰기 결과 ----
export interface RawCoverRewrite {
  postingId?: number | null
  answers?:
    | {
        question?: string | null
        limit?: number | string | null
        text?: string | null
        unsupportedSkills?: (string | null)[] | null
        isTrimmed?: boolean | null
      }[]
    | null
}

export interface CoverRewriteAnswer {
  text: string
  limit: number
  charCount: number
  overBy: number
  /** 글·답변·경험 어디에도 없는데 다시 쓴 글에 나온 공고 기술 */
  unsupportedSkills: string[]
  /** 글·답변에 없는 숫자가 든 문장을 서버가 뺐으면 true */
  isTrimmed: boolean
}

/** 오류 코드별 문구를 고르는 데 쓰는 오류 값. ApiError·AiJobError 가 이 모양을 만족한다. */
export interface CoverError {
  code?: string
  message?: string
}
