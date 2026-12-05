import http from './http'
import type { PageResponse } from '@/types/api'
import type { Checkin, CheckinPayload } from '@/types/experience'

/**
 * 체크인 id → 그 체크인이 달린 경험 기록 id. GET /checkins 목록(쪽당 최대 50건)을 앞에서부터 읽어
 * 찾는 id 를 모두 찾거나 maxPages 쪽을 읽으면 멈춘다. 한 건씩 조회하지 않아 요청 수가 쪽 수로 묶인다.
 * @returns 못 찾은 id 는 빠진다
 */
export async function findCheckinExperiences(
  ids: Iterable<number>,
  { maxPages = 4 }: { maxPages?: number } = {},
): Promise<Map<number, number>> {
  const wanted = new Set(ids)
  const found = new Map<number, number>()
  for (let page = 0; page < maxPages && found.size < wanted.size; page++) {
    const { data } = await http.get<PageResponse<Checkin>>('/checkins', {
      params: { page, size: 50 },
    })
    const rows = data?.content ?? []
    for (const c of rows)
      if (wanted.has(c.id) && c.experienceId != null) found.set(c.id, c.experienceId)
    if (rows.length < 50 || (page + 1) * 50 >= (data?.totalElements ?? 0)) break
  }
  return found
}

export async function createCheckin(payload: CheckinPayload): Promise<Checkin> {
  return (await http.post<Checkin>('/checkins', payload)).data
}

export async function updateCheckin(id: number, payload: CheckinPayload): Promise<Checkin> {
  return (await http.patch<Checkin>(`/checkins/${id}`, payload)).data
}

export async function deleteCheckin(id: number): Promise<void> {
  await http.delete(`/checkins/${id}`)
}
