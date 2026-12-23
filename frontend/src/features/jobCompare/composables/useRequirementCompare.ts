import { ref, watch } from 'vue'
import { toApiError } from '@/api/http'
import { getRequirementStats } from '@/api/postings'
import type { ApiError } from '@/types/api'
import type { RequirementStats } from '@/types/posting'
import type { JobPair } from '../jobCompareRules'

/** 두 직무의 요구 역량 비율. 공개 API 라 비회원도 그래프를 본다. 쌍이 바뀌면 늦게 온 앞 응답은 버린다. */
export function useRequirementCompare(getPair: () => JobPair | null) {
  const stats = ref<{ a: RequirementStats; b: RequirementStats } | null>(null)
  const loading = ref(false)
  const error = ref<ApiError | null>(null)
  let seq = 0

  async function load() {
    const pair = getPair()
    const mySeq = ++seq
    error.value = null
    if (!pair) return
    loading.value = true
    try {
      const [a, b] = await Promise.all([getRequirementStats(pair.a), getRequirementStats(pair.b)])
      if (mySeq === seq) stats.value = { a, b }
    } catch (e) {
      if (mySeq !== seq) return
      stats.value = null
      error.value = toApiError(e)
    } finally {
      if (mySeq === seq) loading.value = false
    }
  }
  watch(() => `${getPair()?.a}-${getPair()?.b}`, load, { immediate: true })

  return { stats, loading, error, load }
}
