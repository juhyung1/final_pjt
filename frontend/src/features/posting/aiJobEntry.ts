// 알림에서 ?aiJobId= 를 달고 공고 화면(S-20 공고 도우미, S-35 자소서)에 들어올 때의 판단(순수 함수).
// 서버 GET /ai-jobs/{id} 응답은 feature 와 결과(result)를 준다. 끝난 작업의 result 에는 postingId 가 있다.
import type { AiJobResponse } from '@/types/ai'

/** 자소서 작업의 종류: 초안(COVER_DRAFT)은 draft, 첨삭(COVER_REVIEW)은 review. */
export type CoverJobKind = 'draft' | 'review'

type JobLike = Pick<AiJobResponse<{ postingId?: number | null }>, 'feature' | 'result'>

/** 쿼리 값에서 작업 id 를 읽는다. 숫자 문자열이 아니면 빈 문자열(= 알림에서 온 게 아님). */
export function aiJobIdParam(value: unknown): string {
  return typeof value === 'string' && /^\d+$/.test(value) ? value : ''
}

/**
 * 끝난 작업은 result.postingId 로 이 공고의 작업인지 확인한다. 아직 안 끝났거나 실패한 작업에는 result 가 없어
 * 공고까지는 확인할 수 없다(남의 작업은 서버가 404 로 막는다).
 */
function isPostingOf(job: JobLike, postingId: number): boolean {
  const owner = job.result?.postingId
  return owner === undefined || owner === null || owner === postingId
}

/** 이 공고의 자소서 작업이면 초안·첨삭 중 무엇인지, 아니면 null(다른 feature 이거나 다른 공고의 작업). */
export function coverJobKind(job: JobLike, postingId: number): CoverJobKind | null {
  const kind =
    job.feature === 'COVER_DRAFT' ? 'draft' : job.feature === 'COVER_REVIEW' ? 'review' : null
  return kind !== null && isPostingOf(job, postingId) ? kind : null
}

/** 이 공고의 공고 도우미(POSTING_HELPER) 작업인지. */
export function isHelperJobOf(job: JobLike, postingId: number): boolean {
  return job.feature === 'POSTING_HELPER' && isPostingOf(job, postingId)
}

/** 초안·첨삭 중 먼저 읽어 볼 쪽. 탭이 review 면 첨삭부터 시도해 GET 을 한 번 줄인다. */
export function coverTryOrder(tab: unknown): CoverJobKind[] {
  return tab === 'review' ? ['review', 'draft'] : ['draft', 'review']
}

/** 작업 종류에 맞는 탭 쿼리 값(draft 는 기본이라 쿼리에 두지 않는다). */
export function coverTabQuery(kind: CoverJobKind): 'review' | undefined {
  return kind === 'review' ? 'review' : undefined
}

/** 결과에 담긴 첫 문항. 입력 칸을 채우는 데 쓴다(첨삭 때 낸 내 글은 결과에 없어 채우지 않는다). */
export function coverResultQuestion(
  result: { answers?: { question?: string | null }[] | null } | null | undefined,
): string {
  return result?.answers?.[0]?.question ?? ''
}
