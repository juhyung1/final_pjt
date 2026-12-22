import type { AdminUser } from '@/types/admin'

/**
 * 멘토 신청을 승인하면 서버가 그 회원의 역할을 MENTOR 로 바꾼다. 아래 회원 표에 그 회원이 보이면 같은 쪽·검색어를 유지한 채 그 줄만 고친다.
 * 표에 없거나(다른 쪽·검색 밖) 이미 같은 역할이거나 ADMIN 이면 같은 배열을 그대로 돌려준다(바뀐 게 없다는 뜻).
 */
export function patchUserRole(users: AdminUser[], userId: number, role: string): AdminUser[] {
  const index = users.findIndex((user) => user.id === userId)
  if (index < 0) return users
  const current = users[index]
  if (current.role === role || current.role === 'ADMIN') return users
  const next = users.slice()
  next[index] = { ...current, role }
  return next
}
