import http from './http'

export async function listAdminPostings(page, size) {
  const { data } = await http.get('/admin/postings', { params: { page, size } })
  return data
}
export async function getAdminPosting(id) {
  return (await http.get(`/admin/postings/${id}`)).data
}
export async function saveAdminPosting(id, payload) {
  return id == null
    ? (await http.post('/admin/postings', payload)).data
    : (await http.patch(`/admin/postings/${id}`, payload)).data
}
export async function deleteAdminPosting(id) {
  await http.delete(`/admin/postings/${id}`)
}
