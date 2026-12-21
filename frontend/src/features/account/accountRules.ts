import type { SignupForm } from '@/types/user'

// 로그인·가입 입력 규칙(서버 AuthController 의 Credentials·Registration 과 같다: 필수, 아이디·이름·닉네임 50자,
// 가입 비밀번호 8~20자·영어 대문자·소문자·숫자·특수문자 각 1개 이상·공백 뺀 ASCII 글자만(서버 PasswordRule 과 같다), 필수 약관 2개).
// 비밀번호 확인 칸은 화면에서만 비교한다(서버로 보내지 않는다).
// 칸을 벗어날 때(blur) 먼저 알려 주는 용도이고, 최종 판단은 서버가 한다. 반환: { 칸 이름: 문구 }
// 비밀번호 규칙은 가입에만 건다. 로그인(validateLogin)은 규칙 전에 가입한 회원도 들어와야 해서 비어 있는지만 본다.
export const LOGIN_ID_MAX = 50
export const NAME_MAX = 50
export const PASSWORD_MIN = 8
export const PASSWORD_MAX = 20

// 가입 비밀번호에 쓸 수 있는 특수문자: 공백을 뺀 키보드 기호 32개(ASCII). 정규식 이스케이프를 피하려고 문자열로 둔다.
export const PASSWORD_SPECIALS = '!"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~'

type Errors = Record<string, string>

const isUpper = (c: string) => c >= 'A' && c <= 'Z'
const isLower = (c: string) => c >= 'a' && c <= 'z'
const isDigit = (c: string) => c >= '0' && c <= '9'
const isSpecial = (c: string) => PASSWORD_SPECIALS.includes(c)

/** 공백을 뺀 ASCII 글자(영문·숫자·특수문자)가 아닌 글자(한글·공백·이모지·악센트 문자 등)가 있는지 */
function hasDisallowedChar(chars: string[]): boolean {
  return chars.some((c) => !(isUpper(c) || isLower(c) || isDigit(c) || isSpecial(c)))
}

/** 가입 비밀번호에서 처음 어긋난 규칙의 문구. 모두 지켰으면 빈 문자열. 비어 있는지는 호출하는 쪽이 먼저 본다. */
function passwordProblem(password: string): string {
  const chars = Array.from(password)
  if (hasDisallowedChar(chars))
    return '비밀번호는 영어, 숫자, 특수문자만 쓸 수 있어요. 한글·공백·이모지는 쓸 수 없어요.'
  if (chars.length < PASSWORD_MIN) return `비밀번호는 ${PASSWORD_MIN}자 이상이어야 해요.`
  if (chars.length > PASSWORD_MAX) return `비밀번호는 ${PASSWORD_MAX}자까지 쓸 수 있어요.`
  if (!chars.some(isUpper)) return '비밀번호에 영어 대문자를 하나 이상 넣어 주세요.'
  if (!chars.some(isLower)) return '비밀번호에 영어 소문자를 하나 이상 넣어 주세요.'
  if (!chars.some(isDigit)) return '비밀번호에 숫자를 하나 이상 넣어 주세요.'
  if (!chars.some(isSpecial)) return '비밀번호에 특수문자를 하나 이상 넣어 주세요. (예: ! @ # $ %)'
  return ''
}

export function validateLogin(form: { loginId: string; password: string }): Errors {
  const errors: Errors = {}
  if (!form.loginId.trim()) errors.loginId = '아이디를 입력해 주세요.'
  if (!form.password) errors.password = '비밀번호를 입력해 주세요.'
  return errors
}

export function validateSignup(form: SignupForm): Errors {
  const errors: Errors = {}
  const loginId = form.loginId.trim()
  if (!loginId) errors.loginId = '아이디를 입력해 주세요.'
  else if (loginId.length > LOGIN_ID_MAX)
    errors.loginId = `아이디는 ${LOGIN_ID_MAX}자까지 쓸 수 있어요.`
  if (!form.password) errors.password = '비밀번호를 입력해 주세요.'
  else {
    const problem = passwordProblem(form.password)
    if (problem) errors.password = problem
  }
  if (!form.passwordConfirm) errors.passwordConfirm = '비밀번호를 한 번 더 입력해 주세요.'
  else if (form.passwordConfirm !== form.password)
    errors.passwordConfirm = '비밀번호가 서로 달라요.'
  const name = form.name.trim()
  if (!name) errors.name = '이름을 입력해 주세요.'
  else if (name.length > NAME_MAX) errors.name = `이름은 ${NAME_MAX}자까지 쓸 수 있어요.`
  const nickname = form.nickname.trim()
  if (!nickname) errors.nickname = '닉네임을 입력해 주세요.'
  else if (nickname.length > NAME_MAX) errors.nickname = `닉네임은 ${NAME_MAX}자까지 쓸 수 있어요.`
  // 필수 약관(서버 AccountService.requireAgreements 와 같은 문구)
  if (!form.agreeTerms) errors.agreeTerms = '이용약관에 동의해 주세요.'
  if (!form.agreePrivacy) errors.agreePrivacy = '개인정보 수집·이용에 동의해 주세요.'
  return errors
}

export interface PasswordCheck {
  key: 'length' | 'letters' | 'digit' | 'special'
  label: string
  ok: boolean
}

/**
 * 가입 비밀번호 규칙을 항목별로 확인한다(서버 PasswordRule 과 같은 규칙). 허용 글자(공백 뺀 ASCII) 밖의 글자는
 * 항목으로 따로 두지 않고 가입 버튼을 눌렀을 때 문구(validateSignup)로 알린다. 비어 있으면 모든 항목이 미충족이다.
 */
export function passwordChecks(password: string): PasswordCheck[] {
  const chars = Array.from(password)
  return [
    {
      key: 'length',
      label: `${PASSWORD_MIN}자 이상 ${PASSWORD_MAX}자 이하`,
      ok: chars.length >= PASSWORD_MIN && chars.length <= PASSWORD_MAX,
    },
    {
      key: 'letters',
      label: '영어 대문자·소문자 각각 1개 이상',
      ok: chars.some(isUpper) && chars.some(isLower),
    },
    { key: 'digit', label: '숫자 1개 이상', ok: chars.some(isDigit) },
    { key: 'special', label: '특수문자 1개 이상 (예: ! @ # $ %)', ok: chars.some(isSpecial) },
  ]
}
