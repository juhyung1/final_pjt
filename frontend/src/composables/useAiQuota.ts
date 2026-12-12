import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { fetchAiQuota } from '@/api/aiQuota'
import { useAuthStore } from '@/stores/auth'
import type { AiQuota } from '@/types/aiQuota'
import { isQuotaExhausted, isQuotaPastReset, quotaMessage, quotaWaitMs } from '@/utils/aiQuota'

// 화면 여러 곳이 같은 숫자를 보이므로 상태는 모듈에 하나만 둔다. 숫자는 사용자별이라 누구의 숫자인지 함께 둔다.
const quota = ref<AiQuota | null>(null)
const quotaUserId = ref<number | null>(null)
let inFlight: Promise<void> | null = null
// 읽는 중에 다시 읽어 달라는 요청이 오면 끝난 뒤 한 번 더 읽는다.
// (작업 접수 직후의 요청이 접수 전에 시작한 읽기를 그대로 받아 옛 숫자로 끝나지 않게)
let readAgain = false
// 숫자를 보이는 화면 수. 0이면 타이머·이벤트 리스너를 걸어 두지 않는다.
let subscribers = 0
let resetTimer: ReturnType<typeof setTimeout> | null = null

function currentUserId(): number | null {
  return useAuthStore().user?.id ?? null
}

function clearResetTimer() {
  if (resetTimer !== null) {
    clearTimeout(resetTimer)
    resetTimer = null
  }
}

/**
 * 자정(resetsAt)이 지나면 한도가 새로 채워지므로 그때 다시 읽는다. 값이 바뀔 때마다 이전 타이머를 지우고 새로 건다.
 * 화면이 없거나 숫자가 없으면 걸지 않는다. 오래 남았으면 깨어나서 다시 계산한다(setTimeout 상한).
 */
function scheduleReset() {
  clearResetTimer()
  if (subscribers === 0 || !quota.value) return
  const wait = quotaWaitMs(quota.value, Date.now())
  if (wait === null) return
  resetTimer = setTimeout(() => {
    resetTimer = null
    if (quota.value && isQuotaPastReset(quota.value, Date.now())) void refreshAiQuota()
    scheduleReset()
  }, wait)
}

// 숨겨져 있던 탭은 타이머가 밀리거나 멈추므로, 다시 보이거나 창이 포커스를 받을 때 자정이 지났는지 본다.
function refreshIfPastReset() {
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
  if (quota.value && isQuotaPastReset(quota.value, Date.now())) void refreshAiQuota()
}

function subscribe() {
  subscribers += 1
  if (subscribers === 1 && typeof window !== 'undefined') {
    document.addEventListener('visibilitychange', refreshIfPastReset)
    window.addEventListener('focus', refreshIfPastReset)
  }
  scheduleReset()
}

function unsubscribe() {
  subscribers = Math.max(0, subscribers - 1)
  if (subscribers === 0) {
    clearResetTimer()
    if (typeof window !== 'undefined') {
      document.removeEventListener('visibilitychange', refreshIfPastReset)
      window.removeEventListener('focus', refreshIfPastReset)
    }
  }
}

/**
 * 남은 횟수를 다시 읽는다. 읽는 중이면 그 읽기가 끝난 뒤 한 번 더 읽는다.
 * 실패하면 마지막 값을 그대로 둔다(오류 안내 없음). AI 요청을 보낸 뒤와 429·실패·다시 시도 때 useAiJob 이 부른다.
 * 읽는 사이 사용자가 바뀌었으면 그 결과는 버린다.
 */
export function refreshAiQuota(): Promise<void> {
  if (inFlight) {
    readAgain = true
    return inFlight
  }
  inFlight = (async () => {
    do {
      readAgain = false
      const reader = currentUserId()
      const next = await fetchAiQuota()
      if (next && reader !== null && reader === currentUserId()) {
        quota.value = next
        quotaUserId.value = reader
        scheduleReset()
      }
    } while (readAgain)
  })().finally(() => {
    inFlight = null
  })
  return inFlight
}

/**
 * 오늘 남은 AI 횟수. 마운트할 때와 로그인한 사용자가 바뀔 때 읽는다.
 * 지금 사용자의 숫자가 아니거나 읽지 못했으면 quota·message 가 null 이라 아무것도 보이지 않는다.
 */
export function useAiQuota() {
  const auth = useAuthStore()
  const mine = computed(() => {
    const id = auth.user?.id ?? null
    return id !== null && quotaUserId.value === id ? quota.value : null
  })
  onMounted(() => {
    subscribe()
    void refreshAiQuota()
  })
  onBeforeUnmount(unsubscribe)
  watch(
    () => auth.user?.id ?? null,
    (id, before) => {
      // 로그아웃·계정 전환이면 이전 사용자의 자정 타이머를 끊는다(새 숫자를 읽으면 다시 건다)
      if (id !== before) clearResetTimer()
      if (id !== null && id !== before) void refreshAiQuota()
    },
  )
  return {
    quota: mine,
    message: computed(() => (mine.value ? quotaMessage(mine.value) : null)),
    isExhausted: computed(() => (mine.value ? isQuotaExhausted(mine.value) : false)),
    refresh: refreshAiQuota,
  }
}
