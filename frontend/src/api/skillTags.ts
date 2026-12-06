// 경험 역량 추천(B1, WD-01) 조회·수락·거절. 추천을 만드는 요청은 POST /ai-jobs(feature=SKILL_TAG)이고 useAiJob 이 맡는다.
// 경로와 필드는 API 명세 초안 v1.3 2.2절과 SkillTagController 를 따른다.
import http from './http'
import type {
  CompetencyLevel,
  RawSkillTagItem,
  RawSkillTagSuggestions,
} from '@/types/experience'

/** GET /experiences/{id}/skill-tags — 가장 최근 SKILL_TAG 작업의 추천. */
export async function getSkillTags(experienceId: number): Promise<RawSkillTagSuggestions> {
  const { data } = await http.get<RawSkillTagSuggestions>(`/experiences/${experienceId}/skill-tags`)
  return data
}

/**
 * PATCH /experiences/{id}/skill-tags/{suggestionId} — 수락하면 서버가 경험에 역량 태그를 붙이고(level 생략 시 추천 수준),
 * 거절은 기록만 남긴다. 한 번 정하면 되돌릴 수 없다(409 SUGGESTION_ALREADY_DECIDED).
 */
export async function decideSkillTag(
  experienceId: number,
  suggestionId: number,
  decision: 'ACCEPTED' | 'REJECTED',
  level?: CompetencyLevel,
): Promise<RawSkillTagItem> {
  const { data } = await http.patch<RawSkillTagItem>(
    `/experiences/${experienceId}/skill-tags/${suggestionId}`,
    level ? { decision, level } : { decision },
  )
  return data
}
