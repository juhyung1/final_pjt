import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toApiError } from '@/api/http'
import { getPosting } from '@/api/postings'
import { aiJobIdParam, coverTabQuery, type CoverJobKind } from '../aiJobEntry'
import type { ApiError } from '@/types/api'
import type { Posting } from '@/types/posting'

/**
 * S-35 자소서 화면의 공고 불러오기와 탭. 탭은 ?tab=draft(기본)·review 로 고른다.
 * 알림에서 ?aiJobId= 를 달고 오면 그 작업을 불러오고(useCoverWorkspace), 탭은 작업 종류에 맞춘다(alignTab).
 * 요청 번호(requestSeq)로 늦게 온 옛 응답을 버린다.
 */
export function useCoverPage() {
  const route = useRoute()
  const router = useRouter()

  const postingId = computed(() => String(route.params.id))
  const posting = ref<Posting | null>(null)
  const loading = ref(false)
  const loadError = ref<ApiError | null>(null)

  let requestSeq = 0
  async function load() {
    const seq = ++requestSeq
    loading.value = true
    loadError.value = null
    try {
      const data = await getPosting(postingId.value)
      if (seq === requestSeq) posting.value = data
    } catch (e) {
      if (seq !== requestSeq) return
      posting.value = null
      loadError.value = toApiError(e)
    } finally {
      if (seq === requestSeq) loading.value = false
    }
  }
  watch(
    postingId,
    () => {
      if (route.name === 'CoverLetter') load()
    },
    { immediate: true },
  )

  const hasRequirements = computed(() => (posting.value?.requirements.length ?? 0) > 0)

  // --- 탭 ---
  const isReview = computed(() => route.query.tab === 'review')
  function selectTab(name: 'draft' | 'review') {
    router.replace({ query: { ...route.query, tab: name === 'review' ? 'review' : undefined } })
  }
  const aiJobId = computed(() => aiJobIdParam(route.query.aiJobId))
  // 불러온 작업의 종류와 탭이 어긋나면 작업 종류를 따른다.
  function alignTab(kind: CoverJobKind) {
    if (coverTabQuery(kind) !== (isReview.value ? 'review' : undefined)) selectTab(kind)
  }

  return {
    postingId,
    posting,
    loading,
    loadError,
    hasRequirements,
    isReview,
    aiJobId,
    load,
    selectTab,
    alignTab,
  }
}
