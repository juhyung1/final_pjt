// "화면이 AI 작업의 최종 결과를 받았다"는 신호(POST /ai-jobs/{id}/seen)를 보내는 규칙(순수 함수).
// 서버가 그 작업의 완료·실패 알림을 읽음으로 하거나, 알림이 아직 없으면 읽음 상태로 저장되게 한다.
// 알림 목록을 화면이 다시 읽어 읽음 처리하던 방식(경쟁이 생겨 되돌렸다)과 달리 화면은 신호만 보낸다. 순서 경쟁은 서버가 푼다.

/** 신호를 다시 보내기 전에 기다리는 시간(ms). 첫 시도 뒤 두 번까지 다시 보낸다. */
export const SEEN_RETRY_DELAYS_MS: readonly number[] = [1500, 4000]

/**
 * 같은 요청을 다시 보내도 되는 오류인지. 통신이 끊겼거나(status 없음) 서버 오류(5xx)일 때만 다시 보낸다.
 * 4xx(없는 작업·남의 작업·로그아웃)는 다시 보내도 같다.
 */
export function isRetryableSeenError(error: unknown): boolean {
  const status = (error as { response?: { status?: number } } | null)?.response?.status
  return status === undefined || status >= 500
}

/**
 * 신호를 보낸다. 실패하면(통신 오류·5xx) 정해진 간격으로 다시 보낸다. 끝내 못 보내도 던지지 않고 false 를 돌려준다
 * (알림이 안 읽음으로 남을 뿐이다. 화면의 결과는 이미 보이고 있다). 보냈으면 true.
 * isCurrent 가 false 를 돌려주면(로그아웃·다른 계정) 더 보내지 않는다.
 */
export async function sendSeenWithRetry(
  send: () => Promise<unknown>,
  wait: (ms: number) => Promise<void>,
  isCurrent: () => boolean = () => true,
  delays: readonly number[] = SEEN_RETRY_DELAYS_MS,
): Promise<boolean> {
  for (let attempt = 0; attempt <= delays.length; attempt++) {
    if (attempt > 0) await wait(delays[attempt - 1]!)
    if (!isCurrent()) return false
    try {
      await send()
      return true
    } catch (e) {
      if (!isRetryableSeenError(e)) return false
    }
  }
  return false
}
