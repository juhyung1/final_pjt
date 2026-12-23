// 알림 API (API 명세 2.15). 경로는 서버 NotificationController 와 같다.
// 실시간(SSE) `GET /notifications/stream` 은 EventSource 로 직접 연다(features/notification/notificationStream.ts). 주소만 여기서 정한다.
import http from './http'
import type { PageResponse } from '@/types/api'
import type {
  NotificationItem,
  ReadAllResult,
  UnreadCount,
} from '@/features/notification/types/notification'

/** EventSource 는 axios 를 거치지 않으므로 http.ts 와 같은 기준 주소를 쓴다. */
export const NOTIFICATION_STREAM_URL = `${import.meta.env.VITE_API_BASE_URL ?? '/api'}/notifications/stream`

export async function fetchNotifications(
  page = 0,
  size = 20,
  unreadOnly = false,
): Promise<PageResponse<NotificationItem>> {
  const { data } = await http.get<PageResponse<NotificationItem>>('/notifications', {
    params: { page, size, ...(unreadOnly && { unreadOnly }) },
  })
  return data
}

export async function fetchUnreadCount(): Promise<number> {
  const { data } = await http.get<UnreadCount>('/notifications/unread-count')
  return data.count
}

export async function markNotificationRead(id: number): Promise<NotificationItem> {
  const { data } = await http.patch<NotificationItem>(`/notifications/${id}/read`)
  return data
}

export async function markAllNotificationsRead(): Promise<number> {
  const { data } = await http.patch<ReadAllResult>('/notifications/read-all')
  return data.updatedCount
}

/**
 * 화면이 AI 작업의 최종 결과(성공·실패)를 받았다는 신호. 서버가 그 작업의 안 읽은 완료·실패 알림을 읽음으로 하고,
 * 알림이 아직 없으면 이번 시도의 알림이 읽음 상태로 저장되게 한다(API 명세 2.6). finishedAt 은 받은 결과의 완료 시각이고,
 * 서버의 지금 완료 시각과 다르면(그 사이 다시 시도해 다른 시도가 됨) 서버가 무시한다.
 */
export async function markAiJobSeen(jobId: number, finishedAt?: string | null): Promise<void> {
  await http.post(`/ai-jobs/${jobId}/seen`, finishedAt ? { finishedAt } : undefined)
}
