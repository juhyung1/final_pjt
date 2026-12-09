// AI 요청의 Idempotency-Key 를 정하는 순수 함수(useAiJob 이 쓴다). Vue·axios 를 모르므로 node 테스트로 확인한다.
// 같은 키로 다시 보내면 서버가 새 작업을 만들지 않고 기존 작업을 돌려준다(하루 한도 20회도 줄지 않는다).
// 새 키로 보내면 새 작업 한 건이 생기고 한도를 1회 쓴다.

/** 요청을 새로 만들 때의 키. 호출할 때마다 다르다("다시 만들기"·"다시 시도"가 쓴다). */
export function newRequestKey(): string {
  return crypto.randomUUID()
}

/** 화면이 고정 키를 줬으면 그 키, 없으면 새 키. */
export function pickRequestKey(explicit?: string): string {
  return explicit ?? newRequestKey()
}

/** 공고 도우미 키. 같은 공고면 같은 키이고, "다시 받기"(fresh)는 시각을 붙여 새 키로 보낸다. */
export function helperRequestKey(postingId: number | string, fresh: boolean, now: number): string {
  return `posting-helper-${postingId}${fresh ? `-${now}` : ''}`
}

/** 자소서 키에 붙이는 꼬리표. 뺀 경험이 다르면 다른 요청이고, "다시 만들기"(fresh)는 시각을 붙여 새 키로 보낸다. */
export function coverKeySalt(excluded: readonly number[], fresh: boolean, now: number): string {
  return `${excluded.join('.')}${fresh ? `-${now}` : ''}`
}

/** 기다리기 상태가 바뀌는 사건. */
export type StopWaitingEvent = 'start' | 'open' | 'retry' | 'resume' | 'reset' | 'cancel'

const BUSY_STATUSES: readonly string[] = ['pending', 'running']

/**
 * "기다리기를 멈춘 상태"(stoppedWaiting)가 사건 뒤에 어떻게 되는지.
 * cancel 은 요청이 가는 중(pending·running)이었을 때만 true 로 만든다. 이미 끝났거나 아직 요청한 적 없으면 false 다.
 */
export function stoppedWaitingAfter(event: StopWaitingEvent, statusBefore: string): boolean {
  return event === 'cancel' && BUSY_STATUSES.includes(statusBefore)
}

interface KeyedRequest {
  idempotencyKey: string
}

/** 결과 다시 보기가 할 일: 이미 접수된 작업을 GET 으로 이어 읽거나(get), 같은 키로 POST 하거나(post). */
export type ResumePlan<T extends KeyedRequest> =
  | { kind: 'get'; jobId: number }
  | { kind: 'post'; request: T }

/**
 * "결과 다시 보기"가 할 일을 정한다. 기다리기를 멈춘 상태이고(idle) 기억해 둔 요청이 있을 때만 일을 한다(아니면 null).
 * - 멈추기 전에 서버가 작업 id 를 알려 줬으면(stoppedJobId) POST 하지 않고 그 작업을 GET 으로 이어 읽는다.
 *   알림에서 연 작업(open)은 요청 본문이 불완전하고 키도 서버가 모르는 랜덤 키라 POST 하면 새 작업을 만들거나 검증에 실패한다.
 * - id 를 못 받았으면(접수 응답 전에 멈춤) 같은 Idempotency-Key 로 POST 한다. 서버가 이미 접수했다면 그 작업을 돌려준다.
 */
export function planResume<T extends KeyedRequest>(
  request: T | null,
  status: string,
  stoppedWaiting: boolean,
  stoppedJobId: number | null,
): ResumePlan<T> | null {
  if (request === null || !stoppedWaiting || status !== 'idle') return null
  return stoppedJobId !== null
    ? { kind: 'get', jobId: stoppedJobId }
    : { kind: 'post', request }
}
