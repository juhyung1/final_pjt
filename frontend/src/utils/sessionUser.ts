import type { AuthUser } from '@/types/auth'

// GET /auth/me 응답을 로그인 사용자로 바꾼다. 비회원은 200 + 빈 본문('' 또는 null)이라 null 이다. (회의 D-20)
export function sessionUserFrom(data: AuthUser | '' | null | undefined): AuthUser | null {
  return data ? data : null
}
