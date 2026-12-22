import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { toApiError } from '@/api/http'
import { getLivePosting } from '@/api/postings'
import type { ApiError } from '@/types/api'
import type { LivePostingDetail } from '@/types/posting'

/**
 * 실시간 공공기관 공고 상세의 불러오기. 등록 공고(usePostingDetail)와 같이 늦게 온 옛 응답을 버리고,
 * 다른 공고로 바뀌면 이전 공고를 바로 지운다. 주소(/postings/live/:id)만으로 열리므로 새로고침해도 된다.
 */
export function useLivePostingDetail() {
  const route = useRoute()

  const id = computed(() => String(route.params.id))
  const posting = ref<LivePostingDetail | null>(null)
  const loading = ref(false)
  const error = ref<ApiError | null>(null)

  let requestSeq = 0
  async function load() {
    const seq = ++requestSeq
    loading.value = true
    error.value = null
    if (posting.value && String(posting.value.id) !== id.value) posting.value = null
    try {
      const data = await getLivePosting(id.value)
      if (seq !== requestSeq) return
      posting.value = data
    } catch (e) {
      if (seq !== requestSeq) return
      posting.value = null
      error.value = toApiError(e)
    } finally {
      if (seq === requestSeq) loading.value = false
    }
  }

  watch(
    id,
    () => {
      if (route.name === 'LivePostingDetail') load()
    },
    { immediate: true },
  )

  return { id, posting, loading, error, load }
}
