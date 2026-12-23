// 내가 쓴 자소서를 서버에 저장·조회하는 API(/cover-letters). 공고마다 한 건이고 모두 회원 전용이다.
// AI 초안·첨삭 요청(/ai-jobs)의 규칙은 api/coverLetter.ts 에 있다.
import http, { toApiError } from './http'
import { withSeoulOffset } from '@/utils/seoulTime'
import type { RawSavedCover, SavedCover, SavedCoverItem, SavedCoverValue } from '@/types/savedCover'

const normalize = (raw: RawSavedCover): SavedCover => ({
  questions: raw.questions,
  excluded: raw.excludedExperienceIds ?? [],
  finished: raw.finished,
  version: raw.version,
  updatedAt: withSeoulOffset(raw.updatedAt),
})

/** GET /cover-letters — 최근 순. 공고마다 한 줄이라 쪽을 나누지 않는다. */
export async function listSavedCovers(): Promise<SavedCoverItem[]> {
  const { data } = await http.get<SavedCoverItem[]>('/cover-letters')
  return data.map((item) => ({ ...item, updatedAt: withSeoulOffset(item.updatedAt) }))
}

/** GET /cover-letters/{postingId} — 저장한 글이 없으면(404 COVER_LETTER_NOT_FOUND) null. */
export async function getSavedCover(postingId: string): Promise<SavedCover | null> {
  try {
    const { data } = await http.get<RawSavedCover>(`/cover-letters/${postingId}`)
    return normalize(data)
  } catch (e) {
    if (toApiError(e).status === 404) return null
    throw e
  }
}

/** PUT /cover-letters/{postingId} — baseVersion 은 읽었던 version(처음이면 0). 다르면 409 COVER_LETTER_CONFLICT. */
export async function putSavedCover(
  postingId: string,
  value: SavedCoverValue,
  finished: boolean,
  baseVersion: number,
): Promise<SavedCover> {
  const { data } = await http.put<RawSavedCover>(`/cover-letters/${postingId}`, {
    questions: value.questions.map((q) => ({ ...q, limit: Number(q.limit) })),
    excludedExperienceIds: value.excluded,
    finished,
    baseVersion,
  })
  return normalize(data)
}

/** DELETE /cover-letters/{postingId} — 이미 없어도 204. */
export async function deleteSavedCover(postingId: number): Promise<void> {
  await http.delete(`/cover-letters/${postingId}`)
}
