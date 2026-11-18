import http from './http'

/** 공개 프로필·팔로우 — docs/api-contract.md 2장 */

export function getMemberProfile(id) {
  return http.get(`/members/${id}`).then((r) => r.data)
}

/** 이미 팔로우 중이어도 204 */
export function follow(id) {
  return http.put(`/members/${id}/follow`)
}

/** 팔로우하지 않았어도 204 */
export function unfollow(id) {
  return http.delete(`/members/${id}/follow`)
}

/** kind: 'followers' | 'following' → 페이징 MemberSummary */
export function getFollowList(id, kind, { page = 1, size = 20 } = {}) {
  return http.get(`/members/${id}/${kind}`, { params: { page, size } }).then((r) => r.data)
}
