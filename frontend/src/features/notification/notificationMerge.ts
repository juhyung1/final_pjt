// 새로고침(refresh) 응답을 반영할 때, 응답을 기다리는 사이 실시간(SSE)으로 들어온 알림을 잃지 않게 합치는 순수 함수.
// 응답은 알림이 생기기 전에 읽은 쪽일 수 있어서 그대로 덮어쓰면 방금 온 알림이 사라진다.
import type { NotificationItem } from './types/notification'

export interface StreamedArrival {
  seq: number
  id: number
}

/** 로그가 무한히 커지지 않게 최근 것만 남긴다. */
const MAX_LOG = 50

/** 실시간으로 받은 알림 id 를 순번과 함께 기록한다(오래된 순). */
export function appendArrival(
  log: readonly StreamedArrival[],
  arrival: StreamedArrival,
): StreamedArrival[] {
  return [...log, arrival].slice(-MAX_LOG)
}

/**
 * 새로고침 응답(content·total)에 refresh 시작 뒤(seq > startSeq)에 실시간으로 온 알림을 합친다.
 * - 응답에 이미 있는 알림은 건드리지 않는다(서버 값이 맞다).
 * - 없는 알림은 현재 목록(current)에 있는 것(읽음 처리 반영)을 맨 위에 최신순으로 넣고 total 도 그만큼 늘린다.
 */
export function mergeStreamedArrivals(
  content: readonly NotificationItem[],
  total: number,
  log: readonly StreamedArrival[],
  startSeq: number,
  current: readonly NotificationItem[],
): { content: NotificationItem[]; total: number } {
  const have = new Set(content.map((item) => item.id))
  const byId = new Map(current.map((item) => [item.id, item]))
  const extra: NotificationItem[] = []
  for (const arrival of log) {
    if (arrival.seq <= startSeq || have.has(arrival.id)) continue
    const item = byId.get(arrival.id)
    if (!item) continue
    have.add(arrival.id)
    extra.unshift(item)
  }
  return { content: [...extra, ...content], total: total + extra.length }
}

/**
 * 서버가 알려 준 안 읽은 수(count)보다 캐시한 목록에 안 읽은 행이 더 많으면, 다른 탭·기기에서 읽은 알림이 있는 것이다.
 * 목록은 일부 쪽만 들고 있어 안 읽은 행 수는 서버 값보다 클 수 없으므로(클 때는 항상 낡은 상태), 오탐 없이 목록을 다시 읽을 때를 알 수 있다.
 */
export function hasStaleUnreadRows(items: readonly NotificationItem[], count: number): boolean {
  let unread = 0
  for (const item of items) if (!item.readAt) unread += 1
  return unread > count
}

/**
 * 새로고침이 끝났을 때 안 읽은 수로 쓸 값을 정한다.
 * - 새로고침이 도는 사이 실시간(SSE) 수 이벤트가 왔다면(countSeqChanged) 그 값이 더 새로우므로 REST 값(restCount)으로 덮지 않는다.
 * - 그리고 도는 사이 실시간으로 온 안 읽은 알림 수(streamedUnread)보다 작아지지 않게 한다(수 이벤트가 알림보다 늦거나 없을 때 배지가 0 이 되는 것을 막는다).
 */
export function resolveRefreshCount(
  restCount: number,
  currentCount: number,
  countSeqChanged: boolean,
  streamedUnread: number,
): number {
  const base = countSeqChanged ? currentCount : restCount
  return Math.max(base, streamedUnread)
}

/** refresh 시작 뒤(seq > startSeq)에 실시간으로 온 알림 중 현재 목록에서 아직 안 읽은 것의 수. */
export function countStreamedUnread(
  log: readonly StreamedArrival[],
  startSeq: number,
  current: readonly NotificationItem[],
): number {
  const byId = new Map(current.map((item) => [item.id, item]))
  const seen = new Set<number>()
  let unread = 0
  for (const arrival of log) {
    if (arrival.seq <= startSeq || seen.has(arrival.id)) continue
    seen.add(arrival.id)
    const item = byId.get(arrival.id)
    if (item && !item.readAt) unread += 1
  }
  return unread
}

/**
 * "모두 읽음" 응답을 반영한다. 요청을 보낼 때 목록에 있던 알림(requestedIds)만 읽음으로 바꾼다.
 * 응답을 기다리는 사이 실시간(SSE)으로 온 알림은 서버가 읽음으로 센 것이 아니므로 안 읽음으로 남긴다.
 * 안 읽은 수는, 도는 사이 수 이벤트가 왔다면(countSeqChanged) 그 값(currentCount)이 더 새로우므로 그대로 두고,
 * 오지 않았다면 새로 온 안 읽은 행 수로 맞춘다. 어느 쪽이든 새로 온 안 읽은 행 수보다 작아지지 않게 한다.
 */
export function applyMarkAllRead(
  items: readonly NotificationItem[],
  requestedIds: ReadonlySet<number>,
  at: string,
  currentCount: number,
  countSeqChanged: boolean,
): { items: NotificationItem[]; count: number } {
  let arrivedUnread = 0
  const next = items.map((row) => {
    if (requestedIds.has(row.id)) return row.readAt ? row : { ...row, readAt: at }
    if (!row.readAt) arrivedUnread += 1
    return row
  })
  return { items: next, count: Math.max(countSeqChanged ? currentCount : 0, arrivedUnread) }
}
