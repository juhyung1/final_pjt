import type { RouteLocationRaw } from 'vue-router'
import { CHECKIN_REASONS, COMPETENCY_LEVELS } from '@/api/experiences'
import type { EvidenceItem } from '@/types/analysis'

// 근거 한 줄(S-11)을 화면에 보여 주기 위한 순수 함수들.

/** 체크아웃 근거의 "계기 · 몰입도 · 다시 하고 싶은 정도". 값이 있는 것만 [이름, 값] 으로 돌려준다. */
export function evidenceFacts(item: EvidenceItem): [string, string][] {
  const facts: [string, string][] = []
  if (item.reason) {
    const label = CHECKIN_REASONS.find((r) => r.value === item.reason)?.label ?? item.reason
    facts.push(['계기', label])
  }
  if (item.immersion !== null) facts.push(['몰입도', `${item.immersion} / 5`])
  if (item.retryIntent !== null) facts.push(['다시 하고 싶은 정도', `${item.retryIntent} / 5`])
  return facts
}

/** 역량 태그 참여 수준(1 도움을 받아 했어요 · 2 혼자 했어요)의 이름. 모르는 값이면 빈 문자열. */
export function evidenceLevelLabel(level: number | null): string {
  return COMPETENCY_LEVELS.find((l) => l.value === level)?.label ?? ''
}

/**
 * 근거가 이어지는 기록 화면. 경험·체크아웃은 S-08, 회고는 실험 상세로 보낸다.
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

/** "2026-12-03" → "12/03". 날짜 모양이 아니면 그대로 돌려준다. */
export function shortDate(value: string): string {
  const m = /^\d{4}-(\d{2})-(\d{2})/.exec(value)
  return m ? `${m[1]}/${m[2]}` : value
}

/**
 * S-11 근거 카드 위쪽 흐린 글자(Figma). 경험은 "12/03 · REST API 설계 · 혼자 했어요", 체크아웃은 "12/03 · 스스로 했어요",
 * 회고는 "12/11 · 다시 하고 싶은 정도 4". 값이 없는 조각은 뺀다.
 */
export function evidenceHead(item: EvidenceItem): string {
  const parts = [shortDate(item.doneDate)]
  if (item.sourceType === 'EXPERIENCE') {
    const tag = item.tags[0]
    if (tag)
      parts.push([tag.name, evidenceLevelLabel(tag.level)].filter(Boolean).join(' · '))
  } else if (item.sourceType === 'CHECKIN') {
    const reason = evidenceFacts(item).find(([name]) => name === '계기')
    if (reason) parts.push(reason[1])
  } else if (item.retryIntent !== null) {
    parts.push(`다시 하고 싶은 정도 ${item.retryIntent}`)
  }
  return parts.filter(Boolean).join(' · ')
}

/** S-11 근거 카드의 굵은 글자. 체크아웃은 "몰입 4 · 다시 하고 싶은 정도 5", 나머지는 기록·실험 제목. */
export function evidenceBody(item: EvidenceItem): string {
  if (item.sourceType !== 'CHECKIN') return item.title
  const parts: string[] = []
  if (item.immersion !== null) parts.push(`몰입 ${item.immersion}`)
  if (item.retryIntent !== null) parts.push(`다시 하고 싶은 정도 ${item.retryIntent}`)
  return parts.join(' · ') || item.title
}
