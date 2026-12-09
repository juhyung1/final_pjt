// AI 작업 상태 폴링 루프(useAiJob 이 쓴다). Vue·axios 를 모르는 순수 함수라서
// 시계(now)와 타이머(setTimer)를 밖에서 받아 테스트할 수 있다.
export const POLL_INTERVAL_MS = 2000
export const POLL_TIMEOUT_MS = 60000
export const MAX_POLL_ERRORS = 3

export interface PollOptions<TJob> {
  /** 상태 조회 한 번(GET /ai-jobs/{id}) */
  fetchJob: () => Promise<TJob>
  /** false 면 cancel·재시작·화면 이탈로 무효가 된 루프라서 응답을 버리고 멈춘다 */
  isCurrent: () => boolean
  /** 받은 작업을 반영하고, 끝났으면(성공·실패) true 를 돌려준다 */
  onJob: (job: TJob) => boolean
  /** 60초 안에 끝나지 않았을 때 */
  onTimeout: () => void
  /** 조회 오류가 MAX_POLL_ERRORS 번 이어졌을 때 */
  onFailure: (error: unknown) => void
  now: () => number
  /** 다음 확인 예약. 예약 핸들은 부르는 쪽이 들고 있다가 취소한다 */
  setTimer: (run: () => void, delayMs: number) => void
}

/** 2초 간격으로 조회를 이어 간다. 첫 조회도 2초 뒤에 한다. */
export function startPolling<TJob>(options: PollOptions<TJob>): void {
  const { fetchJob, isCurrent, onJob, onTimeout, onFailure, now, setTimer } = options
  const deadline = now() + POLL_TIMEOUT_MS
  let errorCount = 0

  const tick = async () => {
    if (!isCurrent()) return
    if (now() >= deadline) {
      onTimeout()
      return
    }
    try {
      const job = await fetchJob()
      if (!isCurrent()) return
      errorCount = 0
      if (onJob(job)) return
    } catch (e) {
      if (!isCurrent()) return
      // 일시적인 네트워크 오류는 몇 번 더 기다려 본다.
      if (++errorCount >= MAX_POLL_ERRORS) {
        onFailure(e)
        return
      }
    }
    setTimer(tick, POLL_INTERVAL_MS)
  }

  setTimer(tick, POLL_INTERVAL_MS)
}
