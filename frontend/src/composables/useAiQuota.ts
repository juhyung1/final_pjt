import { computed, onMounted, ref } from 'vue'
import { fetchAiQuota } from '@/api/aiQuota'
import type { AiQuota } from '@/types/aiQuota'
import { isQuotaExhausted, quotaMessage } from '@/utils/aiQuota'

// 화면 여러 곳이 같은 숫자를 보이므로 상태는 모듈에 하나만 둔다.
const quota = ref<AiQuota | null>(null)
let inFlight: Promise<void> | null = null

/**
 * 남은 횟수를 다시 읽는다. 읽는 중이면 그 요청을 기다리고, 실패하면 마지막 값을 그대로 둔다(오류 안내 없음).
 * AI 요청을 보낸 뒤와 429 를 받았을 때 useAiJob 이 부른다.
 */
export function refreshAiQuota(): Promise<void> {
  inFlight ??= fetchAiQuota()
    .then((next) => {
      if (next) quota.value = next
    })
    .finally(() => {
      inFlight = null
    })
  return inFlight
}

/** 오늘 남은 AI 횟수. 마운트할 때 한 번 읽는다. 읽지 못했으면 quota·message 가 null 이라 아무것도 보이지 않는다. */
export function useAiQuota() {
  onMounted(refreshAiQuota)
  return {
    quota,
    message: computed(() => (quota.value ? quotaMessage(quota.value) : null)),
    isExhausted: computed(() => (quota.value ? isQuotaExhausted(quota.value) : false)),
    refresh: refreshAiQuota,
  }
}
