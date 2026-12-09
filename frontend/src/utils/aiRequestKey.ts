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

/**
 * "결과 다시 보기"로 다시 보낼 요청. 기다리기를 멈춘 상태이고(idle) 기억해 둔 요청이 있을 때만 그 요청(같은 키 포함)을 돌려준다.
 * 새로고침 등으로 기억해 둔 요청이 없으면 null 이다(아무것도 하지 않는다).
 */
export function planResume<T extends KeyedRequest>(
  request: T | null,
  status: string,
  stoppedWaiting: boolean,
): T | null {
  return request !== null && stoppedWaiting && status === 'idle' ? request : null
}
