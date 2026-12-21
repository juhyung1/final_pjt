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
 * 새로고침 응답(content)에 refresh 시작 뒤(seq > startSeq)에 실시간으로 온 알림을 합친다(목록 행만; 개수·쪽 계산은 서버 값만 쓴다).
 * - 응답에 이미 있는 알림은 건드리지 않는다(서버 값이 맞다).
 * - 없는 알림은 현재 목록(current)에 있는 것(읽음 처리 반영)을 맨 위에 최신순으로 넣는다.
 */
export function mergeStreamedArrivals(
  content: readonly NotificationItem[],
  log: readonly StreamedArrival[],
  startSeq: number,
  current: readonly NotificationItem[],
): NotificationItem[] {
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
  return [...extra, ...content]
}

/**
 * 쪽 응답 하나만 보고 "이 쪽 뒤에 서버에 행이 더 있었는가"를 정한다(응답이 만들어진 시점의 서버 값).
 * 클라이언트가 실시간 도착분으로 total 을 고쳐 추측하지 않는다. 쪽이 밀려 겹치는 행은 appendPage 가 id 로 거른다.
 */
export function pageHasMore(pageIndex: number, pageSize: number, totalElements: number): boolean {
  return (pageIndex + 1) * pageSize < totalElements
}

/** "더 보기" 응답의 행을 id 중복 없이 뒤에 붙인다(새 알림이 오면 옛 행이 다음 쪽으로 밀려 겹칠 수 있다). */
export function appendPage(
  items: readonly NotificationItem[],
  content: readonly NotificationItem[],
): NotificationItem[] {
  const known = new Set(items.map((item) => item.id))
  return [...items, ...content.filter((item) => !known.has(item.id))]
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
 * 새로고침이 끝났을 때 안 읽은 수로 쓸 값을 정한다. 서버 값이 기준이다.
 * - 새로고침이 도는 사이 실시간(SSE) 수 이벤트가 왔다면(countEventArrived) 그 값이 더 새로우므로 REST 값으로 덮지 않는다.
 * - 아니면 REST 값을 쓴다. 목록 행으로 수를 추측해 올리거나 내리지 않는다.
 */
export function decideRefreshCount(
  restCount: number,
  currentCount: number,
  countEventArrived: boolean,
): number {
  return countEventArrived ? currentCount : restCount
}

/**
 * "모두 읽음" 응답을 반영한다. 요청을 보낼 때 목록에 있던 알림(requestedIds)만 우선 읽음으로 바꾼다(낙관적 반영).
 * 요청 중 실시간(SSE)으로 온 알림은 서버가 그 UPDATE 이전에 저장했는지 이후인지 클라이언트가 알 수 없으므로 건드리지 않는다.
 * 안 읽은 수와 목록의 최종 값은 완료 뒤 서버 새로고침으로 맞춘다.
 */
export function applyMarkAllRead(
  items: readonly NotificationItem[],
  requestedIds: ReadonlySet<number>,
  at: string,
): NotificationItem[] {
  return items.map((row) => (requestedIds.has(row.id) && !row.readAt ? { ...row, readAt: at } : row))
}

/**
 * 서버 기준 재조정 요청을 어떻게 다룰지 정한다. 한 번에 하나만 보내(폭주 방지),
 * 도는 중에 또 요청이 오면 끝난 뒤 한 번 더 돌도록 대기시킨다(도는 응답이 더 오래된 상태일 수 있어서).
 */
export function planReconcile(isReconciling: boolean): 'run' | 'queue' {
  return isReconciling ? 'queue' : 'run'
}
