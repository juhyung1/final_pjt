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

/** 중단 상태가 바뀌는 사건. */
export type StopWaitingEvent = 'start' | 'open' | 'retry' | 'resume' | 'reset' | 'cancel'

const BUSY_STATUSES: readonly string[] = ['pending', 'running']

/**
 * "중단한 상태"(stoppedWaiting)가 사건 뒤에 어떻게 되는지.
 * cancel 은 요청이 가는 중(pending·running)이었을 때만 true 로 만든다. 이미 끝났거나 아직 요청한 적 없으면 false 다.
 */
export function stoppedWaitingAfter(event: StopWaitingEvent, statusBefore: string): boolean {
  return event === 'cancel' && BUSY_STATUSES.includes(statusBefore)
}

/** 중단한 요청을 다시 시도할 수 있는지. 중단한 상태이고(idle) 기억해 둔 요청이 있을 때만이다. */
export function canResume(
  request: { idempotencyKey: string } | null,
  status: string,
  stoppedWaiting: boolean,
): boolean {
  return request !== null && stoppedWaiting && status === 'idle'
}

/**
 * 요청이 처리됐는지 알 수 없는 실패인지. 응답이 아예 없거나(0), 앞단 서버가 대신 답한 502·504,
 * 작업을 저장한 뒤 응답을 만들다 실패했을 수 있는 500 이다.
 * 4xx 나 503 처럼 서버가 직접 거절한 응답은 처리되지 않은 것이 분명하다.
 */
export function isResponseLost(status: number | undefined): boolean {
  return !status || status === 500 || status === 502 || status === 504
}
