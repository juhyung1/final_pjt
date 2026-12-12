import { computed, onMounted, ref, watch } from 'vue'
import { fetchAiQuota } from '@/api/aiQuota'
import { useAuthStore } from '@/stores/auth'
import type { AiQuota } from '@/types/aiQuota'
import { isQuotaExhausted, quotaMessage } from '@/utils/aiQuota'

// 화면 여러 곳이 같은 숫자를 보이므로 상태는 모듈에 하나만 둔다. 숫자는 사용자별이라 누구의 숫자인지 함께 둔다.
const quota = ref<AiQuota | null>(null)
const quotaUserId = ref<number | null>(null)
let inFlight: Promise<void> | null = null
// 읽는 중에 다시 읽어 달라는 요청이 오면 끝난 뒤 한 번 더 읽는다.
// (작업 접수 직후의 요청이 접수 전에 시작한 읽기를 그대로 받아 옛 숫자로 끝나지 않게)
let readAgain = false

function currentUserId(): number | null {
  return useAuthStore().user?.id ?? null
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
  onMounted(refreshAiQuota)
  watch(
    () => auth.user?.id ?? null,
    (id, before) => {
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
