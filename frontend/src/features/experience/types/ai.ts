import type { CompetencyOption } from '@/types/experience'

/** AI 역량 추천 칩 한 개의 상태. suggested(점선, ✓확정 ✕제외) → confirmed(태그로 연결) / excluded(제외, 되돌리기 가능). */
export type AiSuggestionState = 'suggested' | 'confirmed' | 'excluded'

export interface AiSuggestion {
  competency: CompetencyOption
  state: AiSuggestionState
}
