// 실시간 알림(SSE) 연결 (API 명세 2.15 "실시간(SSE)"). 서버 NotificationController 의 GET /notifications/stream 을 EventSource 로 연다.
// 서버 이벤트: notification(새 알림) · unread-count(안 읽은 수) · bye(연결 상한 초과·로그아웃 — 다시 붙지 않는다).
// 화면 상태를 건드리지 않는 순수 모듈이라 가짜 EventSource 로 테스트한다(tests/notification-stream.test.mjs).
import type { NotificationItem } from './types/notification'

/** EventSource 중 이 모듈이 쓰는 부분. */
export interface EventSourceLike {
  readyState: number
  addEventListener(type: string, listener: (event: MessageEvent) => void): void
  close(): void
}

export interface StreamHandlers {
  onNotification: (item: NotificationItem) => void
  onUnreadCount: (count: number) => void
  /** 처음 연결이 열렸을 때. 첫 목록을 읽고 연결이 등록되기 전에 생긴 알림은 이벤트로 오지 않으므로 목록을 다시 읽어 맞춘다. */
  onConnected?: () => void
  /** 끊겼다가 다시 붙었을 때. 그 사이 놓친 알림을 다시 읽어 맞춘다. */
  onReconnected?: () => void
}

export interface StreamOptions {
  url: string
  createSource?: (url: string) => EventSourceLike
  /** 테스트에서 시간을 바꾸려고 연다. */
  setTimer?: (fn: () => void, ms: number) => unknown
  clearTimer?: (id: unknown) => void
  retryBaseMs?: number
  retryMaxMs?: number
}

/** EventSource.CLOSED. 브라우저가 스스로 다시 붙지 않는 상태(응답이 401·5xx 이거나 서버가 끊음)다. */
const CLOSED = 2
export const RETRY_BASE_MS = 3000
export const RETRY_MAX_MS = 60_000

/** 서버가 보낸 data 를 알림 한 건으로 읽는다. 모양이 다르면 null (알림 하나 때문에 연결이 깨지지 않게 한다). */
export function parseNotification(data: unknown): NotificationItem | null {
  if (typeof data !== 'string') return null
  try {
    const value = JSON.parse(data) as Partial<NotificationItem> | null
    if (!value || typeof value.id !== 'number' || typeof value.type !== 'string') return null
    if (typeof value.message !== 'string') return null
    return value as NotificationItem
  } catch {
    return null
  }
}

export function parseUnreadCount(data: unknown): number | null {
  if (typeof data !== 'string') return null
  try {
    const count = (JSON.parse(data) as { count?: unknown } | null)?.count
    return typeof count === 'number' && Number.isInteger(count) && count >= 0 ? count : null
  } catch {
    return null
  }
}

/**
 * 연결을 열고, 닫는 함수를 돌려준다. 브라우저가 알아서 다시 붙는 동안(CONNECTING)은 기다리고,
 * 완전히 닫힌 경우(CLOSED)만 3초 → 6초 → … 최대 60초 간격으로 새로 연다. bye 를 받으면 다시 붙지 않는다.
 */
export function openNotificationStream(
  handlers: StreamHandlers,
  options: StreamOptions,
): () => void {
  const create =
    options.createSource ?? ((url: string) => new EventSource(url, { withCredentials: true }))
  const setTimer = options.setTimer ?? ((fn, ms) => setTimeout(fn, ms))
  const clearTimer =
    options.clearTimer ?? ((id) => clearTimeout(id as ReturnType<typeof setTimeout>))
  const base = options.retryBaseMs ?? RETRY_BASE_MS
  const max = options.retryMaxMs ?? RETRY_MAX_MS

  let source: EventSourceLike | null = null
  let timer: unknown = null
  let stopped = false
  let failures = 0
  let hadError = false
  let everOpened = false

  function connect() {
    timer = null
    const current = create(options.url)
    source = current
    current.addEventListener('open', () => {
      failures = 0
      if (hadError) {
        hadError = false
        everOpened = true
        handlers.onReconnected?.()
      } else if (!everOpened) {
        everOpened = true
        handlers.onConnected?.()
      }
    })
    current.addEventListener('notification', (event) => {
      const item = parseNotification(event.data)
      if (item) handlers.onNotification(item)
    })
    current.addEventListener('unread-count', (event) => {
      const count = parseUnreadCount(event.data)
      if (count !== null) handlers.onUnreadCount(count)
    })
    current.addEventListener('bye', () => {
      stopped = true
      current.close()
    })
    current.addEventListener('error', () => {
      hadError = true
      if (stopped || current.readyState !== CLOSED) return
      current.close()
      failures += 1
      timer = setTimer(connect, Math.min(max, base * 2 ** (failures - 1)))
    })
  }

  connect()
  return () => {
    stopped = true
    if (timer !== null) clearTimer(timer)
    timer = null
    source?.close()
    source = null
  }
}
