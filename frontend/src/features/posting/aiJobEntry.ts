// 알림에서 ?aiJobId= 를 달고 공고 화면(S-20 공고 도우미, S-35 자소서)에 들어올 때의 판단(순수 함수).
// 서버 GET /ai-jobs/{id} 응답은 feature 와 결과(result)를 준다. 끝난 작업의 result 에는 postingId 가 있다.
import type { AiJobResponse } from '@/types/ai'
import { MAX_LIMIT, MIN_LIMIT } from '../../api/coverLetter.ts'

/** 자소서 작업의 종류: 초안(COVER_DRAFT)은 draft, 첨삭(COVER_REVIEW)은 review, 다시 쓰기(COVER_REWRITE)는 rewrite. */
export type CoverJobKind = 'draft' | 'review' | 'rewrite'

const KINDS: Record<string, CoverJobKind> = {
  COVER_DRAFT: 'draft',
  COVER_REVIEW: 'review',
  COVER_REWRITE: 'rewrite',
}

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

/** 이 공고의 자소서 작업이면 초안·첨삭·다시 쓰기 중 무엇인지, 아니면 null(다른 feature 이거나 다른 공고의 작업). */
export function coverJobKind(job: JobLike, postingId: number): CoverJobKind | null {
  const kind = KINDS[job.feature ?? ''] ?? null
  return kind !== null && isPostingOf(job, postingId) ? kind : null
}

/** 이 공고의 공고 도우미(POSTING_HELPER) 작업인지. */
export function isHelperJobOf(job: JobLike, postingId: number): boolean {
  return job.feature === 'POSTING_HELPER' && isPostingOf(job, postingId)
}

/** 먼저 읽어 볼 순서. 탭이 가리키는 종류부터 시도해 GET 을 줄인다. */
export function coverTryOrder(tab: unknown): CoverJobKind[] {
  const all: CoverJobKind[] = ['draft', 'review', 'rewrite']
  const first = all.find((kind) => kind === tab) ?? 'draft'
  return [first, ...all.filter((kind) => kind !== first)]
}

/** 작업 종류에 맞는 탭 쿼리 값(draft 는 기본이라 쿼리에 두지 않는다). */
export function coverTabQuery(kind: CoverJobKind): 'review' | 'rewrite' | undefined {
  return kind === 'draft' ? undefined : kind
}

/**
 * 같은 화면에서 aiJobId 쿼리가 바뀌었을 때 작업에 묶인 입력(문항·내 글·안내)을 비워야 하는지.
 * 새 알림 작업을 열 때(값이 있고 이전과 다름)만 true 다. 쿼리가 사라지면(일반 진입) 같은 공고라서 입력은 그대로 둔다.
 * 처음 마운트는 변경이 아니라서 부르지 않는다(입력 칸이 이미 비어 있다).
 */
export function shouldResetCoverInputs(previous: string, next: string): boolean {
  return next !== '' && next !== previous
}

/**
 * aiJobId 가 바뀌었을 때 일반 임시저장(useDraft)을 어떻게 할지. 알림 결과 화면(aiJobId 있음)은 일반 임시저장 키로 저장하면 안 된다.
 * 'stop' = 알림으로 들어감(일반 임시저장을 한 번 저장하고 멈춤), 'start' = 알림에서 일반 화면으로 돌아옴(키를 다시 정해 시작), 'none' = 그대로.
 */
export function coverDraftAction(previous: string, next: string): 'stop' | 'start' | 'none' {
  if (previous === next) return 'none'
  return next !== '' ? 'stop' : 'start'
}

/** 결과에 담긴 첫 문항. 입력 칸을 채우는 데 쓴다(첨삭 때 낸 내 글은 결과에 없어 채우지 않는다). */
export function coverResultQuestion(
  result: { answers?: { question?: string | null }[] | null } | null | undefined,
): string {
  return result?.answers?.[0]?.question ?? ''
}

/**
 * 결과에 담긴 첫 문항의 글자 수 제한. 서버가 받는 범위(MIN_LIMIT~MAX_LIMIT)의 정수일 때만 쓰고(문자열 "500" 도 숫자로 읽는다),
 * 없거나 범위 밖이면 null 이라 화면이 기본값을 그대로 둔다.
 */
export function coverResultLimit(
  result: { answers?: { limit?: number | string | null }[] | null } | null | undefined,
): number | null {
  const raw = result?.answers?.[0]?.limit
  if (raw === undefined || raw === null || raw === '') return null
  const limit = Number(raw)
  return Number.isInteger(limit) && limit >= MIN_LIMIT && limit <= MAX_LIMIT ? limit : null
}

/** 알림 결과의 각 문항을 같은 순서로 복원한다. 첨삭 결과에는 작성한 원문이 없다. */
export function coverResultQuestions(
  result:
    | { answers?: { question?: string | null; limit?: number | string | null }[] | null }
    | null
    | undefined,
  fallback: number,
) {
  return (result?.answers ?? []).slice(0, 3).map((answer) => ({
    question: answer.question ?? '',
    limit: coverResultLimit({ answers: [answer] }) ?? fallback,
    text: '',
  }))
}
