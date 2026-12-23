import type { FieldErrorMap } from './types/form'

/** 경험 작성·수정 단계. 1분 체크아웃은 새 경험을 저장한 뒤 팝업으로 받는다. */
export type ExperienceStep = 1 | 2

export const EXPERIENCE_STEPS = [
  { step: 1, label: '한 일', title: '어떤 일을 했나요?' },
  { step: 2, label: '역량', title: '어떤 역량을 썼나요?' },
] as const

/** 오류 칸 이름이 어느 단계에 있는지. competencies[0].level 같은 이름은 모두 2단계다. */
export const stepOfField = (field: string): ExperienceStep =>
  /^competencies\b/.test(field) ? 2 : 1

/** 오류가 있는 가장 앞 단계. 없으면 null 이다(통신 오류처럼 칸에 붙지 않는 오류). */
export function firstErrorStep(fields: FieldErrorMap): ExperienceStep | null {
  const steps = Object.entries(fields)
    .filter(([, message]) => message)
    .map(([field]) => stepOfField(field))
  return steps.length ? (Math.min(...steps) as ExperienceStep) : null
}

/** 처음 열 단계. AI 역량 추천 알림(?step=2)이나 기다리던 추천(?aiJobId=)으로 수정 화면을 열면 역량부터 보인다. */
export function initialStep(isEdit: boolean, query: Record<string, unknown>): ExperienceStep {
  return isEdit && (query.step === '2' || Boolean(query.aiJobId)) ? 2 : 1
}
