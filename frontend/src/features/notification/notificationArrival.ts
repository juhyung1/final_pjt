// 새 알림이 도착했을 때(실시간 SSE 또는 60초 다시 읽기) 무엇을 새 알림으로 볼지, 토스트를 어떻게 만들지 정한다(순수 함수).
// 벨이 흔들리고 배지가 커졌다 돌아오고 토스트가 오른쪽 위에서 들어오는 움직임(되풀이 규칙은 arrivalAttention.ts)은 이 결과를 받은 화면이 맡는다.
import type { ToastMessage } from './composables/useToast'
import { notificationKind, notificationTarget } from './notificationView.ts'
import type { NotificationItem } from './types/notification'

/** AI 작업 알림은 화면이 결과를 이미 봤다는 신호(seen)와 순서가 엇갈릴 수 있어 서버 목록을 다시 읽어 확인한 뒤에 알린다. */
export function isAiJobNotification(item: Pick<NotificationItem, 'type'>): boolean {
  return item.type === 'AI_JOB_SUCCEEDED' || item.type === 'AI_JOB_FAILED'
}

/** 이전에 본 적 없고 아직 안 읽은 알림이면 새 알림이다. 읽음으로 저장된 알림(이미 결과를 본 작업)은 알리지 않는다. */
export function isFreshArrival(
  item: Pick<NotificationItem, 'id' | 'readAt'>,
  knownIds: ReadonlySet<number>,
): boolean {
  return !knownIds.has(item.id) && !item.readAt
}

/**
 * 목록(최신순)에서 새로 생긴 안 읽은 알림 중 가장 최근 것. 없으면 null.
 * knownIds 가 비어 있으면(처음 읽을 때) 예전 알림을 새 알림으로 착각하지 않게 null 이다.
 * selfAnnouncedJobId 는 화면이 완료 팝업을 직접 띄우는 AI 작업(챗봇)이다. 팝업이 두 번 뜨지 않게 건너뛴다.
 */
export function findFreshArrival(
  content: readonly NotificationItem[],
  knownIds: ReadonlySet<number>,
  selfAnnouncedJobId: number | null = null,
): NotificationItem | null {
  if (knownIds.size === 0) return null
  return (
    content.find(
      (item) =>
        isFreshArrival(item, knownIds) &&
        !(isAiJobNotification(item) && item.targetId === selfAnnouncedJobId),
    ) ?? null
  )
}

/**
 * 새 알림 토스트. 오른쪽 위에 뜨고, 카드 어디를 누르든 알림이 가리키는 곳으로 간다.
 * 갈 곳이 없는 알림은 알림 목록으로 보내 눌러서 확인할 수 있게 한다.
 */
export function arrivalToast(
  item: NotificationItem,
  onOpen?: () => void,
  onDismiss?: () => void,
): ToastMessage {
  return {
    title: item.message,
    to: notificationTarget(item) ?? '/notifications',
    icon: 'bell',
    label: `새 알림 · ${notificationKind(item.type).label}`,
    placement: 'top-right',
    onOpen,
    onDismiss,
  }
}
