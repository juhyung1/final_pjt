import type { CheckinErrorMap, CheckinFormValues } from '../features/experience/types/form'
import type { FieldError } from '../types/api'
import type { Checkin, CheckinPayload } from '../types/experience'

// 체크아웃 입력값의 규칙. 새 기록 작성 화면과 체크아웃 모달이 같은 필수 칸(계기·다시 하고 싶은 정도·몰입도·관련 직무)을 쓴다.

const FIELDS = ['reason', 'retryIntent', 'immersion', 'jobRoleId', 'difficulty'] as const

export function emptyCheckinValues(): CheckinFormValues {
  return { reason: null, retryIntent: null, immersion: null, jobRole: '', difficulty: '' }
}

/** 저장된 체크아웃을 고칠 때의 입력값. 직무가 없으면 "아직 모르겠어요"로 보여 준다. */
export function checkinValuesFrom(checkin: Checkin): CheckinFormValues {
  return {
    reason: checkin.reason,
    retryIntent: checkin.retryIntent ?? null,
    immersion: checkin.immersion ?? null,
    jobRole: checkin.jobRoleId ?? 'none',
    difficulty: checkin.difficulty ?? '',
  }
}

/** 임시저장에서 되살린 값. 체크아웃 칸이 없던 옛 임시저장이면 빈 값이다. */
export function restoreCheckinValues(saved?: Partial<CheckinFormValues>): CheckinFormValues {
  return { ...emptyCheckinValues(), ...saved }
}

export function validateCheckin(values: CheckinFormValues): CheckinErrorMap {
  const errors: CheckinErrorMap = {}
  if (values.reason === null) errors.reason = '하게 된 계기를 골라 주세요.'
  if (values.retryIntent === null) errors.retryIntent = '다시 하고 싶은 정도를 골라 주세요.'
  if (values.immersion === null) errors.immersion = '몰입도를 골라 주세요.'
  if (values.jobRole === '')
    errors.jobRoleId = '관련 직무를 골라 주세요. 모르면 "아직 모르겠어요"를 골라 주세요.'
  return errors
}

/** 검사(validateCheckin)를 통과한 값만 넘긴다. */
export function toCheckinPayload(
  values: CheckinFormValues,
  experienceId: number,
  doneDate: string,
): CheckinPayload {
  if (values.reason === null) throw new Error('하게 된 계기가 없어요.')
  return {
    experienceId,
    doneDate,
    reason: values.reason,
    jobRoleId: typeof values.jobRole === 'number' ? values.jobRole : null,
    immersion: values.immersion,
    retryIntent: values.retryIntent,
    difficulty: values.difficulty.trim() || null,
  }
}

/** 서버 fieldErrors 를 체크아웃 칸별 문구와, 칸에 못 붙이는 문구로 나눈다. */
export function splitCheckinFieldErrors(list: FieldError[]): {
  errors: CheckinErrorMap
  loose: string[]
} {
  const errors: CheckinErrorMap = {}
  const loose: string[] = []
  for (const { field, reason } of list) {
    const name = FIELDS.find((n) => n === field)
    if (name) errors[name] = errors[name] ?? reason
    else loose.push(`${field}: ${reason}`)
  }
  return { errors, loose }
}
