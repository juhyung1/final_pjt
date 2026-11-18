import http from './http'

/** 챌린지 — docs/api-contract.md 7장 */

/** status: 'UPCOMING' | 'ONGOING' | 'ENDED' | undefined(전체) */
export function getChallenges({ status, page = 1, size = 20 } = {}, { signal } = {}) {
  return http.get('/challenges', { params: { status: status || undefined, page, size }, signal }).then((r) => r.data)
}

export function getChallenge(id, { signal } = {}) {
  return http.get(`/challenges/${id}`, { signal }).then((r) => r.data)
}

/** 운영자: { title, description, ingredientId, startDate, endDate, targetCount, imageUrl } */
export function createChallenge(form) {
  return http.post('/challenges', form).then((r) => r.data)
}

export function deleteChallenge(id) {
  return http.delete(`/challenges/${id}`)
}

/** 참여 (이미 참여했어도 200) → Progress */
export function joinChallenge(id) {
  return http.put(`/challenges/${id}/participants/me`).then((r) => r.data)
}

/** 내 달성도 → Progress, 미참여면 404 */
export function getMyProgress(id) {
  return http.get(`/challenges/${id}/progress/me`).then((r) => r.data)
}

export function getChallengePosts(id, { page = 1, size = 10 } = {}) {
  return http.get(`/challenges/${id}/posts`, { params: { page, size } }).then((r) => r.data)
}
