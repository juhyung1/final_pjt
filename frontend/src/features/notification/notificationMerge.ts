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
