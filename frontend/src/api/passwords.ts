// 비밀번호 API: 찾기(메일 링크)·재설정·마이페이지 변경. 경로·본문은 백엔드 EmailAuthController·UserController 를 따른다.
// 찾기·재설정은 로그인 전에 부르므로 401 이어도 로그인 화면으로 보내지 않는다(skipAuthRedirect).
import http from './http'
import type { MailSent } from '@/types/user'

/** POST /auth/password/forgot — 가입 여부와 상관없이 같은 응답. 429·503 MAIL_NOT_CONFIGURED. */
export async function requestPasswordReset(email: string): Promise<MailSent> {
  const { data } = await http.post<MailSent>(
    '/auth/password/forgot',
    { email },
    { skipAuthRedirect: true },
  )
  return data
}

/** POST /auth/password/reset/check — 204. 400 INVALID_RESET_TOKEN(만료·사용됨). */
export async function checkResetToken(token: string): Promise<void> {
  await http.post('/auth/password/reset/check', { token }, { skipAuthRedirect: true })
}

/** POST /auth/password/reset — 204. */
export async function resetPassword(token: string, password: string): Promise<void> {
  await http.post('/auth/password/reset', { token, password }, { skipAuthRedirect: true })
}

/**
 * POST /users/me/password/check — 204. 틀리면 PUT /users/me/password 와 같은 400, 많이 틀리면 429.
 * 입력칸을 벗어날 때 조용히 보는 확인이라 실패해도 전역 오류 토스트를 띄우지 않는다.
 */
export async function checkCurrentPassword(currentPassword: string): Promise<void> {
  await http.post('/users/me/password/check', { currentPassword }, { skipErrorToast: true })
}

/** PUT /users/me/password — 204. 400 CURRENT_PASSWORD_MISMATCH, 403 PASSWORD_NOT_SUPPORTED(구글 가입). */
export async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  await http.put('/users/me/password', { currentPassword, newPassword })
}
