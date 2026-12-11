// 알림 API (API 명세 2.15). 경로는 서버 NotificationController 와 같다.
// 실시간(SSE) `GET /notifications/stream` 은 아직 붙이지 않았다. 대신 안 읽은 수를 일정 간격으로 다시 읽는다(useNotifications).
import http from './http'
import type { PageResponse } from '@/types/api'
import type {
  NotificationItem,
  ReadAllResult,
  UnreadCount,
} from '@/features/notification/types/notification'

export async function fetchNotifications(
  page = 0,
  size = 20,
  unreadOnly = false,
): Promise<PageResponse<NotificationItem>> {
  const { data } = await http.get<PageResponse<NotificationItem>>('/notifications', {
    params: unreadOnly ? { page, size, unreadOnly: true } : { page, size },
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
