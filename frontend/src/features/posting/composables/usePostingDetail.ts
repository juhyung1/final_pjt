import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { toApiError } from '@/api/http'
import { splitRequirements } from '@/api/postingHelper'
import { getPosting, safeUrl } from '@/api/postings'
import type { ApiError } from '@/types/api'
import type { Posting } from '@/types/posting'

/**
 * S-20 공고 상세의 불러오기. 공개 화면이라 비회원도 본다. 요청 번호(requestSeq)로 늦게 온 옛 응답을 버리고,
 * 다른 공고로 바뀌면 이전 공고를 바로 지워 화면과 저장 대상이 어긋나지 않게 한다.
 */
export function usePostingDetail() {
  const route = useRoute()

  const id = computed(() => String(route.params.id))
  const posting = ref<Posting | null>(null)
  const loading = ref(false)
  const error = ref<ApiError | null>(null)

  let requestSeq = 0
  async function load() {
    const seq = ++requestSeq
    loading.value = true
    error.value = null
    if (posting.value && String(posting.value.id) !== id.value) posting.value = null
    try {
      const data = await getPosting(id.value)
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
      if (route.name === 'PostingDetail') load()
    },
    { immediate: true },
  )

  const link = computed(() => safeUrl(posting.value?.sourceUrl))

  // 필수 · 우대는 2열로, 구분 없음(회사 기술 스택 소개 등 요건인지 우대인지 알 수 없는 것)은 2열 아래 별도 줄로 보여 준다.
  const groups = computed(() => splitRequirements(posting.value?.requirements ?? []))
  const hasRequirements = computed(() => (posting.value?.requirements.length ?? 0) > 0)

  return { id, posting, loading, error, link, groups, hasRequirements, load }
}
