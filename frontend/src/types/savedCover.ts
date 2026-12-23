// 내가 쓴 자소서(/cover-letters) 타입. 근거: CoverLetterDtos.java.
import type { CoverQuestionInput } from './cover'

/** WRITING 저장한 글 · FINISHED 최종본 · AI_ONLY 저장한 글 없이 AI 초안·첨삭만 있음(aiJobId 로 연다) */
export type SavedCoverStatus = 'WRITING' | 'FINISHED' | 'AI_ONLY'

export interface SavedCoverItem {
  postingId: number
  title: string
  company: string
  expiresAt: string | null
  expired: boolean
  status: SavedCoverStatus
  questionCount: number
  writtenCount: number
  aiJobId: number | null
  aiFeature: string | null
  updatedAt: string
}

/** 저장하는 값. excluded 는 초안에서 뺀 경험 id 다. */
export interface SavedCoverValue {
  questions: CoverQuestionInput[]
  excluded: number[]
}

export interface SavedCover extends SavedCoverValue {
  finished: boolean
  version: number
  updatedAt: string
}

export interface RawSavedCover {
  questions: CoverQuestionInput[]
  excludedExperienceIds?: number[] | null
  finished: boolean
  version: number
  updatedAt: string
}
