import http from './http'

export async function createCheckin(payload) {
  return (await http.post('/checkins', payload)).data
}
export async function updateCheckin(id, payload) {
  return (await http.patch(`/checkins/${id}`, payload)).data
}
export async function deleteCheckin(id) {
  await http.delete(`/checkins/${id}`)
}
