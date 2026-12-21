// 회원 API: 가입·아이디 확인·내 정보·프로필·관심 직무·탈퇴·공개 프로필. 경로·본문은 백엔드 UserController 를 따른다(types/user.ts).
// 가입과 아이디 확인은 로그인 전에도 부르므로 401 이어도 로그인 화면으로 보내지 않는다(skipAuthRedirect).
import http from './http'
import type {
  AccountPayload,
  InterestRolesPayload,
  LoginIdCheck,
  ProfilePayload,
  PublicProfile,
  SignupForm,
  SignupPayload,
  UserAccount,
  UserProfile,
} from '@/types/user'

/** GET /users/check-login-id?value= — { available }. */
export async function checkLoginId(value: string): Promise<LoginIdCheck> {
  const { data } = await http.get<LoginIdCheck>('/users/check-login-id', {
    params: { value },
    skipAuthRedirect: true,
  })
  return data
}

/** POST /users — 가입. 409 LOGIN_ID_DUPLICATE 이면 아이디 확인을 다시 하게 한다. */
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
