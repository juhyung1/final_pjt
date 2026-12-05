import type { RouteLocationRaw } from 'vue-router'
import { CHECKIN_REASONS, COMPETENCY_LEVELS } from '@/api/experiences'
import type { EvidenceItem } from '@/types/analysis'

// 근거 한 줄(S-11)을 화면에 보여 주기 위한 순수 함수들.

/** 체크인 근거의 "경위 · 몰입도 · 다시 하고 싶은 정도". 값이 있는 것만 [이름, 값] 으로 돌려준다. */
export function evidenceFacts(item: EvidenceItem): [string, string][] {
  const facts: [string, string][] = []
  if (item.reason) {
    const label = CHECKIN_REASONS.find((r) => r.value === item.reason)?.label ?? item.reason
    facts.push(['경위', label])
  }
  if (item.immersion !== null) facts.push(['몰입도', `${item.immersion} / 5`])
  if (item.retryIntent !== null) facts.push(['다시 하고 싶은 정도', `${item.retryIntent} / 5`])
  return facts
}

/** 역량 태그 수준(1 도움 받아 · 2 독립)의 이름. 모르는 값이면 빈 문자열. */
export function evidenceLevelLabel(level: number | null): string {
  return COMPETENCY_LEVELS.find((l) => l.value === level)?.label ?? ''
}

/**
 * 근거가 이어지는 기록 화면. 경험·체크인은 S-08, 회고는 실험 상세로 보낸다.
 * 가리킬 기록이 없으면 링크를 만들지 않는다(null).
 */
export function evidenceLink(item: EvidenceItem): RouteLocationRaw | null {
  if (item.experienceId !== null) {
    return { name: 'ExperienceDetail', params: { id: item.experienceId } }
  }
  if (item.sourceType === 'RETRO' && item.experimentId !== null) {
    return { name: 'ExperimentDetail', params: { id: item.experimentId } }
  }
  return null
}
