// 스크랩(관심 공고) 목록·수정·삭제 API. 등록 공고 저장(POST /scraps)은 api/postings.ts 의 createScrap 이 한다.
// 목록은 등록 공고와 실시간 공공기관 공고를 합친 GET /saved-postings 다. 고치기·지우기는 종류마다 주소가 다르다(/scraps, /live-scraps).
// 응답은 { id, postingId, livePostingId, title, company, expiresAt, expired, reason, note, savedAt } 이다.
// expired 는 서버가 서울 날짜로 계산한 마감 여부다. 기기 날짜로 다시 계산하지 않는다.
// 제목·회사·마감일은 공고 원본이 아니라 저장할 때의 스냅샷이다. 모두 회원 전용이고 남의 스크랩은 404(SCRAP_NOT_FOUND)다.
import http from './http'
import type { PageResponse } from '@/types/api'
import type { LiveScrapCreateRequest, RawScrap, Scrap, ScrapEditRequest } from '@/types/posting'

/** 스크랩 한 건의 필드 이름을 맞춘다. 저장 이유(reason)와 메모(note)는 사용자가 쓴 글 그대로다. */
export function normalizeScrap(item: RawScrap): Scrap {
  return {
    id: item.id,
    postingId: item.postingId ?? null,
    livePostingId: item.livePostingId ?? null,
    title: item.title ?? '',
    company: item.company ?? '',
    expiresAt: item.expiresAt ?? null,
    expired: typeof item.expired === 'boolean' ? item.expired : null,
    reason: item.reason ?? '',
    note: item.note ?? null,
    savedAt: item.savedAt ?? null,
    scheduleAdded: item.scheduleAdded === true,
  }
}

/** GET /saved-postings?page=&size= — 저장 시각이 최근인 순서. size 는 1~50 이고 벗어나면 400(INVALID_PAGE). */
export async function listScraps(page = 0): Promise<PageResponse<Scrap>> {
  const { data } = await http.get<PageResponse<RawScrap>>('/saved-postings', {
    params: { page, size: 20 },
  })
  const content = (data.content ?? []).map(normalizeScrap)
  return { ...data, content, totalElements: data.totalElements ?? content.length }
}

/** PATCH /scraps/{id} — 저장 이유(필수, 50자)와 메모(500자)를 고친다. 보낸 값으로 둘 다 바뀐다. */
export async function updateScrap(id: number, payload: ScrapEditRequest): Promise<Scrap> {
  const { data } = await http.patch<RawScrap>(`/scraps/${id}`, payload)
  return normalizeScrap(data)
}

/** DELETE /scraps/{id} (204) */
export async function deleteScrap(id: number): Promise<void> {
  await http.delete(`/scraps/${id}`)
}

/** POST /live-scraps — 실시간 공공기관 공고를 저장한다. 저장할 내용은 서버가 받아 둔 목록에서 복사한다. 두 번 저장하면 409. */
export async function createLiveScrap(payload: LiveScrapCreateRequest): Promise<Scrap> {
  const { data } = await http.post<RawScrap>('/live-scraps', payload)
  return normalizeScrap(data)
}

/** PATCH /live-scraps/{id} */
export async function updateLiveScrap(id: number, payload: ScrapEditRequest): Promise<Scrap> {
  const { data } = await http.patch<RawScrap>(`/live-scraps/${id}`, payload)
  return normalizeScrap(data)
}

/** DELETE /live-scraps/{id} (204) */
export async function deleteLiveScrap(id: number): Promise<void> {
  await http.delete(`/live-scraps/${id}`)
}
