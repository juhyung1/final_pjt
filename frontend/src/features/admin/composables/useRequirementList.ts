import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter, type LocationQueryRaw } from 'vue-router'
import { toApiError } from '@/api/http'
import { REVIEW_STATUSES, listRequirements } from '@/api/requirements'
import type { ApiError } from '@/types/api'
import type { ReviewItem } from '@/types/requirement'

export const REQUIREMENT_PAGE_SIZE = 20

const one = (value: unknown): string => (typeof value === 'string' ? value : '')

/**
 * A-02 추출 검수의 조건과 목록. 조건은 주소 쿼리(?status=&postingId=&page=)에 둔다.
 * A-01 에서 공고 하나만 보고 올 때 postingId 를 쓴다. 처리한 카드는 지금 보는 상태와 달라지면 목록에서 빠진다.
 */
export function useRequirementList() {
  const route = useRoute()
  const router = useRouter()

  const status = computed(() => {
    const s = one(route.query.status)
    return REVIEW_STATUSES.some((r) => r.value === s) ? s : 'PENDING'
  })
  const postingId = computed(() =>
    /^\d+$/.test(one(route.query.postingId)) ? one(route.query.postingId) : '',
  )
  const page = computed(() => Math.max(0, Number.parseInt(one(route.query.page), 10) || 0))

  function setQuery(patch: Record<string, string | number>) {
    const query: LocationQueryRaw = { ...route.query, ...patch }
    if (!('page' in patch)) delete query.page
    for (const key of Object.keys(query)) {
      if (query[key] === '' || query[key] === null || query[key] === 0) delete query[key]
    }
    if (query.status === 'PENDING') delete query.status
    router.push({ name: 'AdminRequirement', query })
  }

  const items = ref<ReviewItem[]>([])
  const total = ref(0)
  const loading = ref(false)
  const loadError = ref<ApiError | null>(null)
  let loadSeq = 0

  /** 지금 목록을 읽은 번호. 요청 중에 목록이 다시 읽혔는지 알아보는 데 쓴다. */
  const currentSeq = () => loadSeq

  async function load() {
    const seq = ++loadSeq
    loading.value = true
    loadError.value = null
    try {
      const result = await listRequirements({
        reviewStatus: status.value,
        postingId: postingId.value,
        page: page.value,
        size: REQUIREMENT_PAGE_SIZE,
      })
      if (seq !== loadSeq) return
      items.value = result.items
      total.value = result.total
    } catch (error) {
      if (seq !== loadSeq) return
      items.value = []
      total.value = 0
      loadError.value = toApiError(error)
    } finally {
      if (seq === loadSeq) loading.value = false
    }
  }

  watch(() => [status.value, postingId.value, page.value], load)
  onMounted(load)

  const lastPage = computed(() =>
    Math.max(0, Math.ceil(total.value / REQUIREMENT_PAGE_SIZE) - 1),
  )

  return {
    status,
    postingId,
    page,
    setQuery,
    items,
    total,
    loading,
    loadError,
    lastPage,
    currentSeq,
    load,
  }
}
