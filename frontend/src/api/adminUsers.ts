// 회원 권한 API (A-04, W3-04). 운영자 전용.
// 응답 모양은 백엔드 AdminUserDtos.UserItem 과 PageResponse 를 따른다(types/admin.ts).
import http from './http'
import type { AdminUser, AdminUserListParams, AdminUserPage, AssignableRole } from '@/types/admin'

// 바꿀 수 있는 역할은 USER·MENTOR 뿐이다. ADMIN 회원은 409 ADMIN_ROLE_LOCKED.
export const ASSIGNABLE_ROLES: AssignableRole[] = ['USER', 'MENTOR']

// keyword: loginId·nickname 부분 검색(50자 이하). size 는 1~50, 기본 20.
// 응답: { content: [{ id, loginId, nickname, role, createdAt }], page, size, totalElements }
export async function listAdminUsers({
  keyword = '',
  page = 0,
  size = 20,
}: AdminUserListParams = {}): Promise<AdminUserPage> {
  const params: Required<Pick<AdminUserListParams, 'page' | 'size'>> & { keyword?: string } = {
    page,
    size,
  }
  if (keyword.trim()) params.keyword = keyword.trim()
  return (await http.get<AdminUserPage>('/admin/users', { params })).data
}

// role: 'USER' | 'MENTOR'. 응답은 바뀐 회원 한 줄(목록 항목과 같은 모양).
export async function changeUserRole(id: number, role: AssignableRole): Promise<AdminUser> {
  return (await http.patch<AdminUser>(`/admin/users/${id}/role`, { role })).data
}
