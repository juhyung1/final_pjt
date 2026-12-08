// 로그인·가입 입력 규칙(서버 AuthController 의 Credentials·Registration 과 같다: 필수, 아이디·이름·닉네임 50자, 가입 비밀번호 8~72자).
// 칸을 벗어날 때(blur) 먼저 알려 주는 용도이고, 최종 판단은 서버가 한다. 반환: { 칸 이름: 문구 }
export const LOGIN_ID_MAX = 50
export const NAME_MAX = 50
export const PASSWORD_MIN = 8
export const PASSWORD_MAX = 72

type Errors = Record<string, string>

export function validateLogin(form: { loginId: string; password: string }): Errors {
  const errors: Errors = {}
  if (!form.loginId.trim()) errors.loginId = '아이디를 입력해 주세요.'
  if (!form.password) errors.password = '비밀번호를 입력해 주세요.'
  return errors
}

export function validateSignup(form: {
  loginId: string
  password: string
  name: string
  nickname: string
}): Errors {
  const errors: Errors = {}
  const loginId = form.loginId.trim()
  if (!loginId) errors.loginId = '아이디를 입력해 주세요.'
  else if (loginId.length > LOGIN_ID_MAX)
    errors.loginId = `아이디는 ${LOGIN_ID_MAX}자까지 쓸 수 있어요.`
  if (!form.password) errors.password = '비밀번호를 입력해 주세요.'
  else if (form.password.length < PASSWORD_MIN)
    errors.password = `비밀번호는 ${PASSWORD_MIN}자 이상이어야 해요.`
  else if (form.password.length > PASSWORD_MAX)
    errors.password = `비밀번호는 ${PASSWORD_MAX}자까지 쓸 수 있어요.`
  const name = form.name.trim()
  if (!name) errors.name = '이름을 입력해 주세요.'
  else if (name.length > NAME_MAX) errors.name = `이름은 ${NAME_MAX}자까지 쓸 수 있어요.`
  const nickname = form.nickname.trim()
  if (!nickname) errors.nickname = '닉네임을 입력해 주세요.'
  else if (nickname.length > NAME_MAX) errors.nickname = `닉네임은 ${NAME_MAX}자까지 쓸 수 있어요.`
  return errors
}
