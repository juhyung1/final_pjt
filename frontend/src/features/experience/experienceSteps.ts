import type { CheckinErrorMap, FieldErrorMap } from './types/form'

/** 경험 작성 단계. 수정에는 체크아웃이 없어 앞의 두 단계만 쓴다. */
export type ExperienceStep = 1 | 2 | 3

export const EXPERIENCE_STEPS = [
  { step: 1, label: '한 일', title: '어떤 일을 했나요?' },
  { step: 2, label: '역량', title: '어떤 역량을 썼나요?' },
  { step: 3, label: '체크아웃', title: '1분 체크아웃 · 해 보니 어땠나요?' },
] as const

export const stepsFor = (isEdit: boolean) => EXPERIENCE_STEPS.slice(0, isEdit ? 2 : 3)

/** 오류 칸 이름이 어느 단계에 있는지. competencies[0].level 같은 이름은 모두 2단계다. */
export const stepOfField = (field: string): ExperienceStep =>
  /^competencies\b/.test(field) ? 2 : 1

/** 오류가 있는 가장 앞 단계. 없으면 null 이다(통신 오류처럼 칸에 붙지 않는 오류). */
export function firstErrorStep(
  fields: FieldErrorMap,
  checkin: CheckinErrorMap,
): ExperienceStep | null {
  const steps = Object.entries(fields)
    .filter(([, message]) => message)
    .map(([field]) => stepOfField(field))
  if (steps.length) return Math.min(...steps) as ExperienceStep
  return Object.values(checkin).some(Boolean) ? 3 : null
}

/** 처음 열 단계. AI 역량 추천 알림(?step=2)이나 기다리던 추천(?aiJobId=)으로 수정 화면을 열면 역량부터 보인다. */
export function initialStep(isEdit: boolean, query: Record<string, unknown>): ExperienceStep {
  return isEdit && (query.step === '2' || Boolean(query.aiJobId)) ? 2 : 1
}
