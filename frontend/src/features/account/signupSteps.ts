export type SignupStep = 1 | 2 | 3 | 4

/** 가입 상자의 단계 표시줄. 4단계(내 상황)는 가입이 끝난 뒤에 묻는 선택 단계다. */
export const SIGNUP_STEPS: { step: SignupStep; label: string }[] = [
  { step: 1, label: '이메일' },
  { step: 2, label: '계정' },
  { step: 3, label: '약관' },
  { step: 4, label: '내 상황(선택)' },
]

// 2단계(계정)에서 고치는 칸. 여기 없는 칸(약관)은 3단계에 있다.
const ACCOUNT_FIELDS = ['password', 'passwordConfirm', 'nickname']

/** 계정 단계 칸의 오류만 남긴다. 아직 보지 않은 약관 오류로 "다음"을 막지 않는다. */
export function accountErrors(errors: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(errors).filter(([key]) => ACCOUNT_FIELDS.includes(key)))
}

/** 오류가 있는 칸 중 가장 앞 단계. 오류가 없으면 지금 단계를 그대로 둔다. */
export function stepOfErrors(errors: Record<string, string>, current: SignupStep): SignupStep {
  if (errors.loginId) return 1
  if (Object.keys(accountErrors(errors)).length) return 2
  return current
}
