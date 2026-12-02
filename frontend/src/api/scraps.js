import http from './http'
export async function listScraps(page = 0) { return (await http.get('/scraps', { params: { page, size: 20 } })).data }
export async function updateScrap(id, payload) { return (await http.patch(`/scraps/${id}`, payload)).data }
export async function deleteScrap(id) { await http.delete(`/scraps/${id}`) }
