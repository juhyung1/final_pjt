import type { SkillOption } from '@/features/posting/types/view'
import type { ReviewEditForm } from '@/types/requirement'
import type { Skill } from '@/types/posting'

// A-02 "수정해서 승인"은 요구 역량 하나에 기술 하나만 붙는다. 기술 고르는 칸(SkillPicker)은 여러 개를 다루므로 여기서 한 개로 맞춘다.

/** 고른 기술을 SkillPicker 칩 목록으로 바꾼다. 없으면 빈 목록(칩 없음). */
export function skillChips(skill: ReviewEditForm['skill']): SkillOption[] {
  return skill ? [{ id: String(skill.id), name: skill.name }] : []
}

/** 새 기술을 고르면 이전 기술을 대신한다(하나만 유지). */
export function pickSkill(skill: Skill): NonNullable<ReviewEditForm['skill']> {
  return { id: skill.id, name: skill.name }
}

/** 칩을 눌러 뺀 기술이 지금 고른 기술이면 비우고, 아니면 그대로 둔다. */
export function removeSkill(
  current: ReviewEditForm['skill'],
  id: string,
): ReviewEditForm['skill'] {
  return current && String(current.id) === id ? null : current
}
