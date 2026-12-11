import { computed, ref } from 'vue'
import {
  fetchNotifications,
  fetchUnreadCount,
  markAllNotificationsRead,
  markNotificationRead,
} from '@/api/notifications'
import {
  findUnreadAiJobNotices,
  notificationTarget,
  aiJobOutcomeNoticeType,
  settleAiJobNotices,
  unreadAiJobNotices,
  type AiJobOutcome,
} from '../notificationView'
import { createRequestGuard } from '../requestGuard'
import type { NotificationItem } from '../types/notification'
import { useToast } from './useToast'

// 알림 상태(앱 전체에서 하나). 벨(상단바)과 알림 목록 화면(S-38)이 같은 값을 본다.
// 서버가 주는 값: 목록(최신순)·안 읽은 수·읽음 처리. 실시간(SSE)은 아직 안 붙여서 60초마다 안 읽은 수를 다시 읽는다.
const PAGE_SIZE = 7 // S-38 프레임이 한 번에 7건을 보여 주고 "더 보기"로 더 읽는다
const POLL_MS = 60 * 1000

const items = ref<NotificationItem[]>([])
const unreadCount = ref(0)
const totalElements = ref(0)
const isLoading = ref(false)
const hasError = ref(false)
const isMarkingAll = ref(false) // "모두 읽음" 요청 중
let nextPage = 0
let pollTimer: ReturnType<typeof setInterval> | undefined
// 계정이 바뀌면(resetNotifications) 그 전에 보낸 요청의 응답은 버린다.
const guard = createRequestGuard()

const hasMore = computed(() => items.value.length < totalElements.value)

function replaceFirstPage(content: NotificationItem[], total: number) {
  items.value = content
  totalElements.value = total
  nextPage = 1
}

/** 처음 쪽과 안 읽은 수를 다시 읽는다. announce 가 true 면 새로 생긴 AI 작업 알림을 토스트로도 알린다. */
async function refresh(announce = false) {
  const generation = guard.current()
  isLoading.value = true
  hasError.value = false
  try {
    const knownIds = new Set(items.value.map((item) => item.id))
    const [page, count] = await Promise.all([fetchNotifications(0, PAGE_SIZE), fetchUnreadCount()])
    if (!guard.isCurrent(generation)) return
    replaceFirstPage(page.content, page.totalElements)
    unreadCount.value = count
    // 처음 읽을 때(knownIds 가 비었을 때)는 예전 알림을 새 알림으로 착각하지 않게 알리지 않는다.
    if (announce && knownIds.size > 0) announceNewAiResult(page.content, knownIds)
  } catch {
    if (guard.isCurrent(generation)) hasError.value = true
  } finally {
    if (guard.isCurrent(generation)) isLoading.value = false
  }
}

function announceNewAiResult(content: NotificationItem[], knownIds: Set<number>) {
  const fresh = content.find(
    (item) =>
      !knownIds.has(item.id) && (item.type === 'AI_JOB_SUCCEEDED' || item.type === 'AI_JOB_FAILED'),
  )
  if (!fresh) return
  const { showToast } = useToast()
  showToast({ title: fresh.message, to: notificationTarget(fresh) ?? undefined })
}

async function loadMore() {
  if (isLoading.value || !hasMore.value) return
  const generation = guard.current()
  isLoading.value = true
  try {
    const page = await fetchNotifications(nextPage, PAGE_SIZE)
    if (!guard.isCurrent(generation)) return
    const known = new Set(items.value.map((item) => item.id))
    items.value = [...items.value, ...page.content.filter((item) => !known.has(item.id))]
    totalElements.value = page.totalElements
    nextPage += 1
  } catch {
    if (guard.isCurrent(generation)) hasError.value = true
  } finally {
    if (guard.isCurrent(generation)) isLoading.value = false
  }
}

async function markRead(item: NotificationItem) {
  if (item.readAt) return
  const generation = guard.current()
  try {
    const updated = await markNotificationRead(item.id)
    if (!guard.isCurrent(generation)) return
    items.value = items.value.map((row) => (row.id === item.id ? updated : row))
    unreadCount.value = Math.max(0, unreadCount.value - 1)
  } catch {
    // 읽음 처리에 실패해도 이동은 막지 않는다. 다음 새로고침 때 서버 값으로 맞춘다.
  }
}

async function markAllRead() {
  const generation = guard.current()
  isMarkingAll.value = true
  try {
    await markAllNotificationsRead()
    if (!guard.isCurrent(generation)) return
    const at = new Date().toISOString()
    items.value = items.value.map((row) => (row.readAt ? row : { ...row, readAt: at }))
    unreadCount.value = 0
  } catch {
    if (guard.isCurrent(generation)) hasError.value = true
  } finally {
    isMarkingAll.value = false
  }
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

function startPolling() {
  stopPolling()
  void refresh()
  pollTimer = setInterval(() => void pollUnread(), POLL_MS)
}

function stopPolling() {
  clearInterval(pollTimer)
  pollTimer = undefined
}

/** 로그아웃·다른 계정 로그인 때 이전 계정의 알림이 남지 않게 비우고, 아직 오지 않은 응답도 버리게 한다. */
function resetNotifications() {
  guard.invalidate()
  stopPolling()
  isLoading.value = false
  items.value = []
  unreadCount.value = 0
  totalElements.value = 0
  nextPage = 0
  hasError.value = false
}

// 알림은 작업이 끝난 직후 서버가 만든다. 화면이 결과를 받은 시각과 거의 같아서 첫 조회에 아직 없을 수 있으니 짧게 두 번 더 본다.
const NOTICE_RETRY_MS = [1200, 2500]
const UNREAD_SCAN_SIZE = 50 // 서버가 받는 쪽 크기 상한
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/**
 * AI 작업이 끝난 직후 호출한다(useAiJob). 로그인 상태가 아니면 아무 일도 하지 않는다.
 * jobId 를 주면: 그 작업의 결과를 지금 화면이 받았으므로 완료·실패 알림은 읽음 처리하고 토스트도 띄우지 않는다
 * (결과를 보고 있는 사람에게 벨 배지와 결과를 가리는 토스트가 또 뜨지 않게 한다).
 * jobId 가 없으면 예전처럼 새 AI 알림을 토스트로 알린다.
 * outcome: 화면이 받은 결과(SUCCEEDED·FAILED). 이번 결과의 알림을 읽음 처리하기 전에는 끝내지 않는다. 같은 작업의 옛 실패 알림만 먼저
 * 보이고 이번 알림은 커밋 뒤에 늦게 생길 수 있어서다. 옛 알림은 찾는 대로 함께 읽음 처리한다.
 * finishedAt: 응답이 알려 준 작업 완료 시각(서버 시각). 이 시각 이후의 알림만 이번 결과의 알림으로 본다. 재시도한 작업이 또 실패하면 옛 실패 알림도
 * 같은 type 이라서다. 없으면 type 만 본다.
 * isCurrent: 이 결과를 받은 시도가 아직 유효한지(다시 시도·그만 기다리기·화면 떠남이면 false). 알림이 늦게 와서 읽음 처리를
 * 몇 초 더 기다리는 동안 false 가 되면 멈춘다. 같은 작업 id 로 다시 시도한 다음 시도의 알림을 앞 시도의 루프가 읽음 처리하지 않게 한다.
 */
export function announceAiJobFinished(
  jobId?: number | null,
  isCurrent: () => boolean = () => true,
  outcome: AiJobOutcome = 'SUCCEEDED',
  finishedAt: string | null = null,
) {
  if (jobId == null) {
    void refresh(true)
    return
  }
  void settleAiJobNotice(jobId, isCurrent, outcome, finishedAt)
}

async function settleAiJobNotice(
  jobId: number,
  isCurrent: () => boolean,
  outcome: AiJobOutcome,
  finishedAt: string | null,
) {
  const generation = guard.current()
  // 계정이 바뀌었거나(guard) 이 결과를 받은 시도가 끝났으면(isCurrent) 더 이상 읽음 처리하지 않는다.
  const alive = () => guard.isCurrent(generation) && isCurrent()
  await settleAiJobNotices({
    outcome,
    finishedAt,
    retryMs: NOTICE_RETRY_MS,
    alive,
    wait,
    markRead,
    lookup: async () => {
      await refresh(false)
      if (!alive()) return []
      // 처음 쪽에 이번 결과의 알림이 없으면(그 사이 새 알림이 7건 넘게 쌓였다, 또는 아직 안 만들어졌다) 안 읽은 알림을 쪽마다 더 훑는다.
      const wanted = aiJobOutcomeNoticeType(outcome)
      const notices = unreadAiJobNotices(items.value, jobId)
      if (notices.some((notice) => notice.type === wanted)) return notices
      try {
        const scanned = await findUnreadAiJobNotices(
          (page) => fetchNotifications(page, UNREAD_SCAN_SIZE, true),
          jobId,
          UNREAD_SCAN_SIZE,
        )
        const known = new Set(notices.map((notice) => notice.id))
        return [...notices, ...scanned.filter((notice) => !known.has(notice.id))]
      } catch {
        return notices
      }
    },
  })
}

export function useNotifications() {
  return {
    items,
    unreadCount,
    isLoading,
    hasError,
    isMarkingAll,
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
