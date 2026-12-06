// 운영자 공고 관리 API (A-01). 운영자 전용. 응답 모양은 백엔드 AdminPostingController·AdminPostingService 를 따른다(types/admin.ts).
import http from './http'
import type { AdminPosting, AdminPostingPage, AdminPostingPayload } from '@/types/admin'

export async function listAdminPostings(page: number, size: number): Promise<AdminPostingPage> {
  const { data } = await http.get<AdminPostingPage>('/admin/postings', { params: { page, size } })
  return data
}
export async function getAdminPosting(id: number): Promise<AdminPosting> {
  return (await http.get<AdminPosting>(`/admin/postings/${id}`)).data
}
export async function saveAdminPosting(
  id: number | null,
  payload: AdminPostingPayload,
): Promise<AdminPosting> {
  return id == null
    ? (await http.post<AdminPosting>('/admin/postings', payload)).data
    : (await http.patch<AdminPosting>(`/admin/postings/${id}`, payload)).data
}
export async function deleteAdminPosting(id: number): Promise<void> {
  await http.delete(`/admin/postings/${id}`)
}
