// 회원 API: 이메일 인증·가입·내 정보·프로필·관심 직무·탈퇴·공개 프로필. 경로·본문은 백엔드 UserController·EmailAuthController 를 따른다(types/user.ts).
// 가입과 이메일 인증은 로그인 전에 부르므로 401 이어도 로그인 화면으로 보내지 않는다(skipAuthRedirect).
import http from './http'
import type {
  AccountPayload,
  InterestRolesPayload,
  MailSent,
  NicknameAvailability,
  ProfilePayload,
  PublicProfile,
  SignupForm,
  SignupPayload,
  UserAccount,
  UserProfile,
} from '@/types/user'

/** POST /auth/email/code — 가입 인증 번호를 메일로 보낸다. 409 LOGIN_ID_DUPLICATE(이미 쓰는 주소), 429 MAIL_COOLDOWN·MAIL_LIMIT, 503 MAIL_NOT_CONFIGURED. */
export async function sendEmailCode(email: string): Promise<MailSent> {
  const { data } = await http.post<MailSent>(
    '/auth/email/code',
    { email },
    { skipAuthRedirect: true },
  )
  return data
}

/** POST /auth/email/verify — 204. 400 CODE_MISMATCH·CODE_EXPIRED·CODE_ATTEMPTS_EXCEEDED·CODE_INVALID. */
export async function verifyEmailCode(email: string, code: string): Promise<void> {
  await http.post('/auth/email/verify', { email, code }, { skipAuthRedirect: true })
}

/** POST /auth/nickname/check — 가입 화면에서 닉네임을 쓸 수 있는지 확인한다. 최종 확인은 가입 요청이 한다. */
export async function checkNickname(nickname: string): Promise<boolean> {
  const { data } = await http.post<NicknameAvailability>(
    '/auth/nickname/check',
    { nickname },
    { skipAuthRedirect: true, skipErrorToast: true },
  )
  return data.available
}

/** POST /users — 인증한 이메일로 가입. 400 EMAIL_NOT_VERIFIED(인증 만료), 409 LOGIN_ID_DUPLICATE. */
export async function signup(form: SignupForm): Promise<void> {
  const { loginId, password, name, nickname, agreeTerms, agreePrivacy } = form
  const payload: SignupPayload = { loginId, password, name, nickname, agreeTerms, agreePrivacy }
  await http.post('/users', payload, { skipAuthRedirect: true })
}

/** GET /users/me */
export async function getMyAccount(): Promise<UserAccount> {
  const { data } = await http.get<UserAccount>('/users/me')
  return data
}

/** GET /users/me/profile */
export async function getMyProfile(): Promise<UserProfile> {
  const { data } = await http.get<UserProfile>('/users/me/profile')
  return data
}

/** PUT /users/me/profile — 400 INVALID_EXPLORE_GOAL. */
export async function saveMyProfile(payload: ProfilePayload): Promise<UserProfile> {
  const { data } = await http.put<UserProfile>('/users/me/profile', payload)
  return data
}

/** PATCH /users/me — 닉네임·학습 단계. 응답의 닉네임을 로그인 정보에 반영하는 것은 부른 쪽이다. */
export async function updateMyAccount(payload: AccountPayload): Promise<UserAccount> {
  const { data } = await http.patch<UserAccount>('/users/me', payload)
  return data
}

/** PUT /users/me/interest-roles */
export async function saveInterestRoles(payload: InterestRolesPayload): Promise<UserAccount> {
  const { data } = await http.put<UserAccount>('/users/me/interest-roles', payload)
  return data
}

/** DELETE /users/me — 본문에 현재 비밀번호를 담는다. 204. */
/** DELETE /users/me. 구글 가입 회원은 password 없이(null) 보내고, 먼저 구글 재인증을 마쳐야 한다(아니면 400 REAUTH_REQUIRED). */
export async function withdrawAccount(password: string | null): Promise<void> {
  await http.delete('/users/me', { data: password == null ? {} : { password } })
}

/** GET /users/{id} — 공개 프로필과 공개 활동. */
export async function getPublicProfile(id: string): Promise<PublicProfile> {
  const { data } = await http.get<PublicProfile>(`/users/${id}`)
  return data
}

/** PUT /users/me/onboarding — 첫 둘러보기를 봤다고 계정에 남긴다. 여러 번 불러도 같은 결과(멱등). */
export async function markOnboardingSeen(): Promise<void> {
  await http.put('/users/me/onboarding')
}
