import { onMounted, ref } from 'vue'
import { toApiError } from '@/api/http'
import { getActivityCounts } from '@/api/posts'
import type { ApiError } from '@/types/api'
import type { ActivityCounts } from '@/types/community'

/** 커뮤니티 사이드바 내 활동 수(12/21 QA, 회원). 카드가 보일 때(로그인했을 때) 받는다. */
export function useActivityCounts() {
  const counts = ref<ActivityCounts | null>(null) // null = 아직 못 받음
  const loading = ref(false)
  const error = ref<ApiError | null>(null)

  async function load() {
    loading.value = true
    error.value = null
    try {
      counts.value = await getActivityCounts()
    } catch (e) {
      error.value = toApiError(e)
    } finally {
      loading.value = false
    }
  }

  onMounted(load)
  return { counts, loading, error, load }
}
