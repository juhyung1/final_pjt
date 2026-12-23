// 화면이 완료 팝업을 직접 띄우는 AI 작업(챗봇) 하나를 맡아 둔다(순수 상태). 그동안 그 작업의 알림은 토스트로 겹쳐 띄우지 않는다.
// 화면이 결과를 받지 못한 채 기다리기를 멈추면(시간 초과·통신 오류) 그사이 건너뛴 알림을 돌려줘서 대신 알리게 한다.
import type { NotificationItem } from './types/notification'
import { isAiJobNotification, isFreshArrival } from './notificationArrival.ts'

export function createSelfAnnounced() {
  let jobId: number | null = null
  let hasResult = false
  let held: NotificationItem | null = null

  return {
    jobId: () => jobId,
    /**
     * 맡는 작업을 바꾼다(null 이면 놓는다). hasNextResult 는 화면이 그 작업의 최종 결과를 이미 받았는지다.
     * 결과를 못 받은 채 놓으면 그동안 건너뛴 알림을, 아니면 null 을 돌려준다.
     * 사용자가 중단해서 놓을 때는 (null, true)로 불러 건너뛴 알림도 버린다.
     */
    claim(nextJobId: number | null, hasNextResult: boolean): NotificationItem | null {
      const isDropped = nextJobId === null && hasNextResult
      const missed = nextJobId === jobId || isDropped ? null : held
      if (nextJobId !== jobId || hasNextResult) held = null
      jobId = nextJobId
      hasResult = hasNextResult
      return missed
    },
    /** 새로 읽은 목록에 맡은 작업의 새 알림이 있으면 기억한다. 결과를 이미 받았으면 화면이 알렸으므로 기억하지 않는다. */
    hold(content: readonly NotificationItem[], knownIds: ReadonlySet<number>) {
      if (jobId === null || hasResult) return
      const skipped = content.find(
        (item) =>
          isAiJobNotification(item) && item.targetId === jobId && isFreshArrival(item, knownIds),
      )
      if (skipped) held = skipped
    },
    /** 계정이 바뀌면 이전 계정의 알림을 남기지 않는다. */
    reset() {
      jobId = null
      hasResult = false
      held = null
    },
  }
}
