// 운영자 공고 관리 API (A-01). 운영자 전용. 응답 모양은 백엔드 AdminPostingController·AdminPostingService 를 따른다(types/admin.ts).
import http from './http'
import type {
  AdminPosting,
  AdminPostingFilters,
  AdminPostingPage,
  AdminPostingPayload,
  AdminSummaryResult,
} from '@/types/admin'

// 검색·필터는 비어 있지 않은 것만 쿼리로 보낸다: keyword(제목·회사 부분 일치), jobRoleId, deadlineStatus(OPEN·CLOSED·ALWAYS), extractStatus(NONE·RUNNING·FAILED·SUCCEEDED).
export async function listAdminPostings(
  page: number,
  size: number,
  filters?: AdminPostingFilters,
): Promise<AdminPostingPage> {
  const params: Record<string, string | number> = { page, size }
  if (filters?.keyword) params.keyword = filters.keyword
  if (filters?.jobRoleId) params.jobRoleId = filters.jobRoleId
  if (filters?.deadlineStatus) params.deadlineStatus = filters.deadlineStatus
  if (filters?.extractStatus) params.extractStatus = filters.extractStatus
  const { data } = await http.get<AdminPostingPage>('/admin/postings', { params })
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

/** POST /admin/postings/summaries/generate?limit= — 요약 없는 공고를 최신순으로 limit 개(1~50) AI 3줄 요약. 회원 AI 한도를 쓰지 않는다. */
export async function generatePostingSummaries(limit: number): Promise<AdminSummaryResult> {
  const { data } = await http.post<AdminSummaryResult>('/admin/postings/summaries/generate', null, {
    params: { limit },
  })
  return data
}
