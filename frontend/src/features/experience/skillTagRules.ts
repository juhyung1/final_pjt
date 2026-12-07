import type { ApiError } from '@/types/api'
import type { RawSkillTagSuggestions } from '@/types/experience'
import type { AiSuggestion } from './types/ai'

export interface SkillTagView {
  items: AiSuggestion[]
  /** 추천을 받은 뒤 경험이 고쳐져서 수락할 수 없다(서버 stale). */
  isStale: boolean
}

/**
 * GET skill-tags 응답을 칩 목록으로 바꾼다. 서버 결정 PENDING → suggested, REJECTED → excluded, ACCEPTED → confirmed.
 * ACCEPTED 인데 그 태그를 폼에서 이미 뺀 추천은 칩에서 뺀다(서버 태그는 폼을 저장할 때 같이 바뀐다).
 * jobId 를 주면 그 작업의 추천만 쓴다: 이번 작업이 추천을 하나도 못 남기면 서버는 예전 작업의 추천을 주기 때문이다.
 */
export function toSkillTagView(
  raw: RawSkillTagSuggestions,
  isSelected: (competencyId: number) => boolean,
  jobId?: number | null,
): SkillTagView {
  if (jobId != null && raw.jobId !== jobId) return { items: [], isStale: false }
  const items: AiSuggestion[] = []
  for (const item of [...raw.items].sort((a, b) => a.rank - b.rank)) {
    if (item.decision === 'ACCEPTED' && !isSelected(item.competencyId)) continue
    items.push({
      id: item.id,
      competency: { id: item.competencyId, name: item.competencyName },
      level: item.suggestedLevel,
      reason: item.reason,
      state:
        item.decision === 'ACCEPTED'
          ? 'confirmed'
          : item.decision === 'REJECTED'
            ? 'excluded'
            : 'suggested',
    })
  }
  return { items, isStale: raw.stale }
}

/**
 * 수정 화면을 처음 열 때 보여 줄 이전 추천. 아직 정하지 않은(PENDING) 추천이 남아 있으면 그 목록을 주고, 아니면 null 이다
 * (null 이면 화면은 "추천 받기"를 누르기 전까지 추천 영역을 두지 않는다). 알림(SKILL_TAG)에서 수정 화면으로 들어오면 이 추천이 바로 보인다.
 * 추천을 받은 뒤 기록이 고쳐졌으면(stale) isStale 이 true 라서 화면이 안내 문구를 보이고 ✓·✕ 를 잠근다.
 * 이 화면에는 "이번 작업"이 없어서 jobId 로 거르지 않는다.
 */
export function toRestoredSkillTagView(
  raw: RawSkillTagSuggestions,
  isSelected: (competencyId: number) => boolean,
): SkillTagView | null {
  if (!raw.items.some((item) => item.decision === 'PENDING')) return null
  return toSkillTagView(raw, isSelected)
}

/** 수락·거절 오류 문구. 서버 문구가 이미 한국어라서 화면 흐름이 달라지는 코드만 바꾼다. */
export function skillTagDecideMessage(error: Pick<ApiError, 'code' | 'message'>): string {
  if (error.code === 'SUGGESTION_STALE')
    return '추천을 받은 뒤 기록이 고쳐졌어요. 역량 추천을 다시 받아 주세요.'
  if (error.code === 'SUGGESTION_ALREADY_DECIDED') return '이미 확정하거나 제외한 추천이에요.'
  return error.message
}
