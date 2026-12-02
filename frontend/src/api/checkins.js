import http from './http'

/** GET /checkins/{id} — 내 체크인 한 건. experienceId 로 어느 경험 기록에 달렸는지 안다. */
export async function getCheckin(id) {
  return (await http.get(`/checkins/${id}`)).data
}
export async function createCheckin(payload) {
  return (await http.post('/checkins', payload)).data
}
export async function updateCheckin(id, payload) {
  return (await http.patch(`/checkins/${id}`, payload)).data
}
export async function deleteCheckin(id) {
  await http.delete(`/checkins/${id}`)
}
