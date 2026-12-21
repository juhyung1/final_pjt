import http from './http'
import type { GooglePending, GoogleSignupForm, GoogleSignupResult } from '@/types/user'

// 구글 로그인(12/21). 시작·재인증은 화면을 통째로 옮기는 이동이라(구글 승인 화면을 거쳐 서버 콜백으로 돌아온다) axios 가 아니라 주소로 간다.

/** 구글 로그인 시작 주소. redirect 는 로그인 뒤 돌아갈 같은 사이트 경로(서버가 다시 검사한다). */
export function googleStartUrl(mode: 'login' | 'reauth', redirect?: string): string {
  const params = new URLSearchParams({ mode })
  if (redirect) params.set('redirect', redirect)
  return `/api/auth/google/start?${params.toString()}`
}

/** GET /auth/google/pending. 없거나 10분이 지났으면 404 NO_GOOGLE_SIGNUP. */
export async function getGooglePending(): Promise<GooglePending> {
  const { data } = await http.get<GooglePending>('/auth/google/pending', { skipAuthRedirect: true })
  return { email: data.email ?? '', name: data.name ?? '' }
}

/** POST /auth/google/signup → 201. 가입 뒤 서버가 바로 로그인시킨다. 약관 400 TERMS_NOT_AGREED, 닉네임 409 NICKNAME_DUPLICATE. */
export async function googleSignup(form: GoogleSignupForm): Promise<GoogleSignupResult> {
  const { data } = await http.post<GoogleSignupResult>('/auth/google/signup', form, {
    skipAuthRedirect: true,
  })
  return data
}
