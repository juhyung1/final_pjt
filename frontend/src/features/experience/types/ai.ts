import type { CompetencyLevel, CompetencyOption } from '@/types/experience'

/**
 * AI 역량 추천 칩 한 개의 상태. suggested(점선, ✓확정 ✕제외) → confirmed(서버가 태그로 붙임) / excluded(제외).
 * 서버는 한 번 정한 결정을 되돌리지 못해서 confirmed·excluded 에서 suggested 로 돌아가지 않는다.
 */
export type AiSuggestionState = 'suggested' | 'confirmed' | 'excluded'

export interface AiSuggestion {
  /** 서버 추천 id(PATCH 경로에 쓴다). */
  id: number
  competency: CompetencyOption
  /** 추천 수준(1 도움 받아 · 2 독립). 수락하면 이 수준으로 태그가 붙는다. */
  level: CompetencyLevel
  reason: string
  state: AiSuggestionState
}
