import { readonly, ref } from 'vue'
import {
  fetchNotifications,
  fetchUnreadCount,
  markAiJobSeen,
  markAllNotificationsRead,
  markNotificationRead,
  NOTIFICATION_STREAM_URL,
} from '@/api/notifications'
import { sendSeenWithRetry } from '@/utils/aiSeen'
import { createArrivalAttention, type AttentionState } from '../arrivalAttention'
import { arrivalToast, findFreshArrival, isAiJobNotification } from '../notificationArrival'
import {
  appendArrival,
  applyMarkAllRead,
  appendPage,
  decideRefreshCount,
  hasStaleUnreadRows,
  mergeStreamedArrivals,
  planReconcile,
  pageHasMore,
  type StreamedArrival,
} from '../notificationMerge'
import { openNotificationStream } from '../notificationStream'
import { createRequestGuard } from '../requestGuard'
import { createSelfAnnounced } from '../selfAnnounced'
import type { NotificationItem } from '../types/notification'
import { useToast } from './useToast'

// 알림 상태(앱 전체에서 하나). 벨(상단바)과 알림 목록 화면(S-38)이 같은 값을 본다.
// 서버가 주는 값: 목록(최신순)·안 읽은 수·읽음 처리. 새 알림은 실시간(SSE)으로 바로 받고, 연결이 끊겨도 놓치지 않게 60초마다 안 읽은 수도 다시 읽는다.
// 목업(VITE_USE_MOCK)에는 서버가 없어 SSE 를 열지 않는다.
const PAGE_SIZE = 7 // S-38 프레임이 한 번에 7건을 보여 주고 "더 보기"로 더 읽는다
const POLL_MS = 60 * 1000

const items = ref<NotificationItem[]>([])
const unreadCount = ref(0)
const hasMore = ref(false) // 서버가 가장 최근 쪽 응답에서 "뒤에 더 있다"고 한 값
const isLoading = ref(false)
const hasError = ref(false)
const isMarkingAll = ref(false) // "모두 읽음" 요청 중
let nextPage = 0
// 처음 쪽을 새로 읽을 때마다 늘어난다. 더 보기 응답이 도는 사이 목록이 새로 바뀌었으면 그 응답(옛 쪽 번호)은 버린다.
let firstPageEpoch = 0
let pollTimer: ReturnType<typeof setInterval> | undefined
let closeStream: (() => void) | undefined
// SSE 가 안 읽은 수를 알려 줄 때마다 1 씩 늘어난다. 읽음 요청이 도는 사이에 늘었다면 서버가 이미 그 읽음을 센 값이다.
let countEventSeq = 0
// 실시간으로 받은 알림의 기록. refresh 가 도는 사이 온 알림을 응답에 합치는 데 쓴다.
let streamSeq = 0
let streamLog: StreamedArrival[] = []
const useMock = import.meta.env.VITE_USE_MOCK === 'true'
// 새 알림이 도착할 때마다 1 씩 늘어난다. 벨은 이때 알림 창·목록을 보고 있었으면 바로 확인한 것으로 친다.
const arrivalSeq = ref(0)
// 확인할 때까지 종·배지를 다시 움직이는 상태. 벨과 토스트가 이 값을 보고 그린다.
const attentionState = ref<AttentionState>({
  hasUnseen: false,
  pulse: 0,
  arrivalPulse: 0,
  quietPulse: 0,
})
const attention = createArrivalAttention({
  onChange: (state) => {
    attentionState.value = state
  },
  isHidden: () => typeof document !== 'undefined' && document.hidden,
})
if (typeof document !== 'undefined')
  document.addEventListener('visibilitychange', () => attention.visibilityChanged())
// 화면이 완료 팝업을 직접 띄우는 AI 작업(챗봇). 이 작업의 알림은 벨에만 쌓고 토스트는 겹쳐 띄우지 않는다.
const selfAnnounced = createSelfAnnounced()
// 계정이 바뀌면(resetNotifications) 그 전에 보낸 요청의 응답은 버린다.
const guard = createRequestGuard()

function replaceFirstPage(content: NotificationItem[], total: number) {
  items.value = content
  hasMore.value = pageHasMore(0, PAGE_SIZE, total)
  nextPage = 1
  firstPageEpoch += 1
  forgetReadRows(content)
}

/** 읽음이 된 줄(다른 탭·기기에서 읽은 것 포함)은 더 알리지 않는다. */
function forgetReadRows(rows: readonly NotificationItem[]) {
  for (const row of rows) if (row.readAt) attention.read(row.id)
}

/** 처음 쪽과 안 읽은 수를 다시 읽는다. announce 가 true 면 새로 생긴 안 읽은 알림을 토스트로도 알린다. */
async function refresh(announce = false) {
  const generation = guard.current()
  isLoading.value = true
  hasError.value = false
  try {
    const knownIds = new Set(items.value.map((item) => item.id))
    const startSeq = streamSeq
    const startCountSeq = countEventSeq
    const [page, count] = await Promise.all([fetchNotifications(0, PAGE_SIZE), fetchUnreadCount()])
    if (!guard.isCurrent(generation)) return
    // 응답을 기다리는 사이 실시간으로 온 알림은 응답에 없을 수 있어 합쳐서 반영한다.
    const merged = mergeStreamedArrivals(page.content, streamLog, startSeq, items.value)
    replaceFirstPage(merged, page.totalElements)
    // 안 읽은 수는 서버 값이 기준이다. 응답을 기다리는 사이 수 이벤트가 왔다면 그 값이 더 새로우니 낡은 REST 값으로 덮지 않는다.
    unreadCount.value = decideRefreshCount(
      count,
      unreadCount.value,
      countEventSeq !== startCountSeq,
    )
    // 안 읽은 알림이 하나도 없으면(다른 탭·기기에서 모두 읽음) 첫 쪽 밖의 것까지 더 알리지 않는다.
    // 응답을 기다리는 사이 새로 온 알림이 있으면 이 0 은 낡은 값이라 그대로 둔다.
    if (unreadCount.value === 0 && streamSeq === startSeq) attention.acknowledge()
    // 처음 읽을 때(knownIds 가 비었을 때)는 예전 알림을 새 알림으로 착각하지 않게 알리지 않는다.
    if (announce) {
      selfAnnounced.hold(page.content, knownIds)
      const fresh = findFreshArrival(page.content, knownIds, selfAnnounced.jobId())
      if (fresh) announceArrival(fresh)
    }
  } catch {
    if (guard.isCurrent(generation)) hasError.value = true
  } finally {
    if (guard.isCurrent(generation)) isLoading.value = false
  }
}

/**
 * 새 알림 하나를 알린다: 벨·배지 움직임(attention)과 오른쪽 위 토스트. 토스트를 누르면 그 알림을 읽음 처리하고 이동한다.
 * 토스트를 누르거나 닫으면 벨의 되풀이 움직임도 멈춘다.
 */
function announceArrival(item: NotificationItem) {
  attention.arrive(item.id)
  arrivalSeq.value += 1
  const { showToast } = useToast()
  const open = () => {
    attention.acknowledge()
    void markRead(item)
  }
  showToast(arrivalToast(item, open, attention.acknowledge))
}

/**
 * 실시간으로 새 알림이 왔다. 목록 맨 위에 넣고 알린다(안 읽은 수는 곧이어 오는 unread-count 이벤트가 맞춘다).
 * AI 작업 알림은 화면이 결과를 이미 봤다는 신호와 순서가 엇갈릴 수 있어, 목록을 다시 읽어 읽음이 아닌 것만 알린다(refresh(true)).
 */
function receiveNotification(item: NotificationItem) {
  if (isAiJobNotification(item)) {
    void refresh(true)
    return
  }
  if (items.value.some((row) => row.id === item.id)) return
  items.value = [item, ...items.value]
  streamSeq += 1
  streamLog = appendArrival(streamLog, { seq: streamSeq, id: item.id })
  announceArrival(item)
}

async function loadMore() {
  if (isLoading.value || !hasMore.value) return
  const generation = guard.current()
  const startEpoch = firstPageEpoch
  isLoading.value = true
  try {
    const pageIndex = nextPage
    const page = await fetchNotifications(pageIndex, PAGE_SIZE)
    if (!guard.isCurrent(generation) || startEpoch !== firstPageEpoch) return
    // 쪽이 더 있는지는 이 응답이 만들어진 시점의 서버 값만 본다. 밀려서 겹친 행은 id 로 거른다.
    items.value = appendPage(items.value, page.content)
    hasMore.value = pageHasMore(pageIndex, PAGE_SIZE, page.totalElements)
    nextPage += 1
  } catch {
    if (guard.isCurrent(generation)) hasError.value = true
  } finally {
    if (guard.isCurrent(generation)) isLoading.value = false
  }
}

async function markRead(item: NotificationItem) {
  // 누른 순간 멈춘다(읽음 요청이 늦거나 실패해도).
  attention.read(item.id)
  if (item.readAt) return
  const generation = guard.current()
  const seqBefore = countEventSeq
  pendingReadRequests += 1
  try {
    const updated = await markNotificationRead(item.id)
    if (!guard.isCurrent(generation)) return
    items.value = items.value.map((row) => (row.id === item.id ? updated : row))
    // 서버는 읽음을 저장한 뒤 응답보다 먼저 unread-count 를 보낼 수 있다. 그 값은 이미 이 읽음을 센 값이라 또 빼지 않는다.
    if (countEventSeq === seqBefore) unreadCount.value = Math.max(0, unreadCount.value - 1)
  } catch {
    // 읽음 처리에 실패해도 이동은 막지 않는다. 다음 새로고침 때 서버 값으로 맞춘다.
  } finally {
    pendingReadRequests -= 1
  }
}

async function markAllRead() {
  const generation = guard.current()
  // 요청을 보낼 때 목록에 있던 알림만 읽음으로 바꾼다. 응답을 기다리는 사이 실시간으로 온 알림은 안 읽음으로 남긴다.
  const requestedIds = new Set(items.value.map((row) => row.id))
  isMarkingAll.value = true
  pendingReadRequests += 1
  let succeeded = false
  try {
    await markAllNotificationsRead()
    if (!guard.isCurrent(generation)) return
    // 요청 시점의 행만 먼저 읽음으로 보여 주고, 개수는 건드리지 않는다. 최종 값은 아래에서 서버 기준으로 맞춘다.
    items.value = applyMarkAllRead(items.value, requestedIds, new Date().toISOString())
    forgetReadRows(items.value)
    succeeded = true
  } catch {
    if (guard.isCurrent(generation)) hasError.value = true
  } finally {
    pendingReadRequests -= 1
    isMarkingAll.value = false
  }
  // 요청 중 온 알림이 서버의 일괄 읽음에 포함됐는지는 클라이언트가 알 수 없다. 완료 뒤 서버 기준으로 한 번 맞춘다.
  if (succeeded) runReconcile()
}

/** 안 읽은 수가 바뀌었으면 목록도 다시 읽는다. */
async function pollUnread() {
  const generation = guard.current()
  try {
    const count = await fetchUnreadCount()
    if (!guard.isCurrent(generation)) return
    if (count !== unreadCount.value) await refresh(true)
  } catch {
    // 네트워크가 잠깐 끊겨도 벨 숫자를 그대로 둔다.
  }
}

// 이 화면이 보낸 읽음 요청이 도는 수. 도는 동안 온 count 는 이 요청의 결과라 목록을 다시 읽지 않는다.
let pendingReadRequests = 0
let isReconciling = false
let reconcileQueued = false

/** 서버 기준으로 목록·수를 다시 읽는다. 한 번에 하나만 돌고, 도는 중 온 요청은 끝난 뒤 한 번 더 돈다. */
function runReconcile() {
  if (planReconcile(isReconciling) === 'queue') {
    reconcileQueued = true
    return
  }
  isReconciling = true
  void refresh(true).finally(() => {
    isReconciling = false
    if (reconcileQueued) {
      reconcileQueued = false
      runReconcile()
    }
  })
}

/**
 * 다른 탭·기기에서 읽어 count 가 줄었는데 이 탭의 목록은 여전히 안 읽음으로 남은 경우 목록을 다시 읽는다.
 * 요청은 한 번에 하나만 보낸다(이벤트가 몰려도 폭주하지 않게).
 */
function reconcileAfterCount(count: number) {
  if (pendingReadRequests > 0 || isReconciling || !hasStaleUnreadRows(items.value, count)) return
  runReconcile()
}

function startPolling() {
  stopPolling()
  void refresh()
  pollTimer = setInterval(() => void pollUnread(), POLL_MS)
  if (!useMock && typeof EventSource !== 'undefined') {
    const generation = guard.current()
    closeStream = openNotificationStream(
      {
        onNotification: (item) => {
          if (guard.isCurrent(generation)) receiveNotification(item)
        },
        onUnreadCount: (count) => {
          if (!guard.isCurrent(generation)) return
          countEventSeq += 1
          unreadCount.value = count
          reconcileAfterCount(count)
        },
        // 연결이 등록되기 전에 생긴 알림은 이벤트로 오지 않으므로 처음 열릴 때도 목록을 다시 읽는다.
        onConnected: () => {
          if (guard.isCurrent(generation)) void refresh(true)
        },
        // 끊겼던 사이에 생긴 알림은 다시 읽어 맞추고, 새로 생긴 것은 알린다.
        onReconnected: () => void refresh(true),
      },
      { url: NOTIFICATION_STREAM_URL },
    )
  }
}

function stopPolling() {
  clearInterval(pollTimer)
  pollTimer = undefined
  closeStream?.()
  closeStream = undefined
}

/** 로그아웃·다른 계정 로그인 때 이전 계정의 알림이 남지 않게 비우고, 아직 오지 않은 응답도 버리게 한다. */
function resetNotifications() {
  guard.invalidate()
  stopPolling()
  isLoading.value = false
  items.value = []
  unreadCount.value = 0
  hasMore.value = false
  nextPage = 0
  countEventSeq = 0
  pendingReadRequests = 0
  isReconciling = false
  reconcileQueued = false
  streamSeq = 0
  streamLog = []
  firstPageEpoch = 0
  selfAnnounced.reset()
  hasError.value = false
  attention.reset()
  // 오른쪽 위 팝업(새 알림·도우미 답변)은 이전 계정의 것이라 함께 지운다.
  const { toast, hideToast } = useToast()
  if (toast.value?.placement === 'top-right') hideToast()
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/**
 * AI 작업이 끝난 직후 호출한다(useAiJob). 로그인 상태가 아니면 아무 일도 하지 않는다.
 * 새 AI 알림을 벨과 토스트에 바로 반영한다.
 */
export function announceAiJobFinished() {
  void refresh(true)
}

/**
 * 이 화면이 서버가 알려 준 AI 작업의 최종 결과(성공·실패)를 받았을 때 호출한다.
 * 서버에 "결과를 봤다"고 알리면 서버가 그 작업의 알림을 읽음으로 하거나 읽음 상태로 저장한다(알림 생성과의 순서는 서버가 푼다).
 * 그 뒤에 알림을 다시 읽어, 이 작업의 알림은 벨 배지·토스트로 또 뜨지 않고 다른 작업의 안 읽은 알림만 알린다.
 * 신호를 못 보내도(통신 오류) 알림을 다시 읽는 것까지는 한다: 그때는 평소처럼 안 읽은 알림으로 보인다.
 */
export async function announceAiJobSeen(jobId: number, finishedAt?: string | null) {
  const generation = guard.current()
  await sendSeenWithRetry(
    () => markAiJobSeen(jobId, finishedAt),
    wait,
    () => guard.isCurrent(generation),
  )
  if (!guard.isCurrent(generation)) return
  await refresh(true)
}

/**
 * 완료 팝업을 직접 띄울 AI 작업을 알려 둔다. 더는 직접 알리지 않으면 null 로 되돌려 평소처럼 토스트가 뜨게 한다.
 * hasResult 는 화면이 그 작업의 최종 결과를 받았는지다. 받지 못한 채 되돌리면 그사이 건너뛴 알림을 지금 알린다(이미 읽었으면 알리지 않는다).
 */
export function setSelfAnnouncedAiJob(jobId: number | null, hasResult = false) {
  const missed = selfAnnounced.claim(jobId, hasResult)
  if (!missed) return
  const row = items.value.find((item) => item.id === missed.id) ?? missed
  if (!row.readAt) announceArrival(row)
}

export function useNotifications() {
  return {
    items,
    unreadCount,
    isLoading,
    hasError,
    isMarkingAll,
    arrivalSeq,
    attention: readonly(attentionState),
    acknowledgeArrivals: attention.acknowledge,
    noteArrivalSeen: attention.seenOnArrival,
    hasMore,
    refresh,
    loadMore,
    markRead,
    markAllRead,
    startPolling,
    stopPolling,
    resetNotifications,
  }
}
