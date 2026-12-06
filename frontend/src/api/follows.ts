// W3-01 팔로우 API. 경로·응답은 백엔드 FollowController 를 따른다(모두 회원 전용, 401 이면 http 가 로그인으로 보낸다).
//   POST   /users/{id}/follow      → 201 FollowStatus. 409 ALREADY_FOLLOWING·SELF_FOLLOW, 404 USER_NOT_FOUND
//   DELETE /users/{id}/follow      → 204. 이미 취소돼 있어도 204 라서 두 번 눌러도 같은 결과다
//   GET    /users/{id}/followers·followings?page=&size= → { content: FollowUser[], page, size, totalElements }, size 1~50
import http from './http'
import type { PageResponse } from '@/types/api'
import type { FollowListKind, FollowStatus, FollowUser } from '@/types/follow'

export const FOLLOW_PAGE_SIZE = 20

export async function followUser(id: number | string): Promise<FollowStatus> {
  const { data } = await http.post<FollowStatus>(`/users/${id}/follow`)
  return data
}

export async function unfollowUser(id: number | string): Promise<void> {
  await http.delete(`/users/${id}/follow`)
}

export async function listFollowUsers(
  kind: FollowListKind,
  id: number | string,
  page = 0,
): Promise<PageResponse<FollowUser>> {
  const { data } = await http.get<PageResponse<FollowUser>>(`/users/${id}/${kind}`, {
    params: { page, size: FOLLOW_PAGE_SIZE },
  })
  return { ...data, content: data.content ?? [] }
}
