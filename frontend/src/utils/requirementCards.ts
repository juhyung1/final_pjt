import type { Requirement } from '@/types/posting'

/** 카드 한 장에 그릴 묶음. 같은 요건 구분·역량·원문 인용이면 기술(skill)만 모아 칩으로 보여 준다. */
export interface RequirementCardGroup {
  key: string
  requirementType: string
  title: string
  quote: string
  skills: string[]
  /** 묶인 원래 항목들(첫 항목 id 를 v-for key 에 쓴다) */
  items: Requirement[]
}

/** 원문 인용 비교용: 앞뒤 공백을 지우고 안의 공백·줄바꿈을 한 칸으로 줄인다. */
export function normalizeQuote(quote: string | null | undefined): string {
  return (quote ?? '').replace(/\s+/g, ' ').trim()
}

/**
 * 같은 원문 인용 + 같은 역량 + 같은 요건 구분(필수/우대)인 항목을 한 카드로 합친다.
 * - 인용이 다르면 합치지 않는다. 인용이 비어 있으면 합치지 않고 항목마다 한 카드로 둔다.
 * - 필수와 우대는 섞지 않는다.
 * - 순서는 입력 순서(처음 나온 항목 자리)를 지킨다. skills 는 중복 없이 입력 순서대로.
 */
export function groupRequirementCards(items: Requirement[]): RequirementCardGroup[] {
  const groups: RequirementCardGroup[] = []
  const byKey = new Map<string, RequirementCardGroup>()
  for (const item of items) {
    const quote = normalizeQuote(item.quote)
    const title = item.competencyName || item.name
    const competency = item.competencyId ?? `n:${title}`
    const key = quote ? `${item.requirementType}|${competency}|${quote}` : `id:${item.id}`
    const skill = item.skillName && item.skillName !== title ? item.skillName : ''
    let group = byKey.get(key)
    if (!group) {
      group = { key, requirementType: item.requirementType, title, quote, skills: [], items: [] }
      byKey.set(key, group)
      groups.push(group)
    }
    group.items.push(item)
    if (skill && !group.skills.includes(skill)) group.skills.push(skill)
  }
  return groups
}
