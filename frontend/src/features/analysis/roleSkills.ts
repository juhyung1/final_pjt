import type { EvidenceItem } from '@/types/analysis'

/** 카드 한 칸에 보이는 역량 칩 수 */
export const MAX_SKILLS = 4

/**
 * 근거 경험에 표시한 핵심 역량 이름. 근거 API 가 그 직무의 핵심 역량만 준다. 참여 수준이 높은 것(혼자 함)부터 놓고,
 * "없음"(0)으로 표시한 것은 뺀다. 같은 역량은 한 번만 나온다.
 */
export function skillNames(items: Pick<EvidenceItem, 'tags'>[]): string[] {
  const best = new Map<string, number>()
  for (const { name, level } of items.flatMap((item) => item.tags)) {
    const value = level ?? 1
    if (name && value > 0) best.set(name, Math.max(best.get(name) ?? 0, value))
  }
  return [...best]
    .sort((a, b) => b[1] - a[1])
    .slice(0, MAX_SKILLS)
    .map(([name]) => name)
}
