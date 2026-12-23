import http from './http'
import type { PageResponse } from '@/types/api'
import type { Checkin, CheckinPayload, DeletionImpact } from '@/types/experience'

/**
 * 체크아웃 id → 그 체크아웃이 달린 경험 기록 id. GET /checkins 목록(쪽당 최대 50건)을 앞에서부터 읽어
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

/**
 * GET /checkins/{id}/deletion-impact — 지우면 함께 사라질 챌린지 인증 수(WT-07).
 * 덤 안내라 실패해도 전역 오류 토스트를 띄우지 않는다(확인창은 기존 문장만 보인다).
 */
export async function getCheckinDeletionImpact(id: number): Promise<DeletionImpact> {
  const { data } = await http.get<DeletionImpact>(`/checkins/${id}/deletion-impact`, {
    skipErrorToast: true,
  })
  return data
}

export async function deleteCheckin(id: number): Promise<void> {
  await http.delete(`/checkins/${id}`)
}

/** 체크아웃을 남긴 날(작성일). 서버가 안 주는 옛 응답이면 체크아웃 날짜로 대신한다. */
export const checkinWrittenDate = (checkin: Checkin): string =>
  checkin.createdDate ?? checkin.doneDate

/**
 * GET /checkins — 내 체크아웃 전체(쪽당 최대 50건, maxPages 쪽까지). 진행 기록(WF28)의 "또 하고 싶었던 일"이 읽는다.
 * sort 기본은 체크아웃 날짜(doneDate) 최신순이고, 'createdAt' 은 체크아웃을 남긴 순서(최신순)다.
 */
export async function listCheckins({
  maxPages = 4,
  sort,
}: { maxPages?: number; sort?: 'doneDate' | 'createdAt' } = {}): Promise<Checkin[]> {
  const all: Checkin[] = []
  for (let page = 0; page < maxPages; page++) {
    const { data } = await http.get<PageResponse<Checkin>>('/checkins', {
      params: { page, size: 50, ...(sort ? { sort } : {}) },
    })
    const rows = data?.content ?? []
    all.push(...rows)
    if (rows.length < 50 || (page + 1) * 50 >= (data?.totalElements ?? 0)) break
  }
  return all
}
