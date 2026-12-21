import type { Requirement } from '@/types/posting'

/** 칩에 보이는 요구 역량 최대 개수. 넘치면 필수 쪽이 먼저 남는다. */
export const MAX_DUTY_CHIPS = 8

export interface DutyChip {
  name: string
  required: boolean
}

/**
 * 공고 상세 "주요 업무" 카드 위쪽 요구 역량 칩. 역량 이름(없으면 요구 이름)이 같은 요구는 하나로 합치고,
 * 한 번이라도 필수(REQUIRED)면 필수 칩이다. 필수가 먼저, 같은 쪽 안에서는 서버가 준 순서다.
 */
export function dutyChips(requirements: Requirement[]): DutyChip[] {
  const byName = new Map<string, DutyChip>()
  for (const r of requirements) {
    const name = (r.competencyName || r.name || '').trim()
    if (!name) continue
    const required = r.requirementType === 'REQUIRED'
    const found = byName.get(name)
    if (found) found.required = found.required || required
    else byName.set(name, { name, required })
  }
  const all = [...byName.values()]
  return [...all.filter((c) => c.required), ...all.filter((c) => !c.required)].slice(0, MAX_DUTY_CHIPS)
}
