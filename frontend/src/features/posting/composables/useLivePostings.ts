import { computed, ref, watch } from 'vue'
import { useRoute, useRouter, type LocationQueryRaw } from 'vue-router'
import { toApiError } from '@/api/http'
import { listLivePostings } from '@/api/postings'
import type { ApiError } from '@/types/api'
import type { LivePosting } from '@/types/posting'

export const LIVE_PAGE_SIZE = 10

const one = (value: unknown): string => (typeof value === 'string' ? value : '')

/**
 * S-19 실시간 공공기관 탭의 상태. NCS 정보통신 고정이라 키워드만 받는다(정렬·필터 없음, 마감 임박순).
 * 키워드(?keyword=)와 쪽(?page=)은 주소 쿼리에 둔다. 서버가 한 번에 목록 전체를 주므로 쪽은 화면에서 나눈다.
 */
export function useLivePostings() {
  const route = useRoute()
  const router = useRouter()

  const keyword = computed(() => one(route.query.keyword))
  const page = computed(() => Math.max(0, Number.parseInt(one(route.query.page), 10) || 0))

  const keywordInput = ref(keyword.value)
  watch(keyword, (value) => {
    keywordInput.value = value
  })

  const items = ref<LivePosting[]>([])
  const fetchedAt = ref<string | null>(null)
  const stale = ref(false)
  const loading = ref(false)
  const loaded = ref(false)
  const error = ref<ApiError | null>(null)

  const totalPages = computed(() => Math.max(1, Math.ceil(items.value.length / LIVE_PAGE_SIZE)))
  // 없는 쪽을 가리키는 주소(?page=99)는 마지막 쪽으로 본다.
  const currentPage = computed(() => Math.min(page.value, totalPages.value - 1))
  const visible = computed(() =>
    items.value.slice(
      currentPage.value * LIVE_PAGE_SIZE,
      currentPage.value * LIVE_PAGE_SIZE + LIVE_PAGE_SIZE,
    ),
  )

  function setQuery(next: { keyword: string; page: number }) {
    const query: LocationQueryRaw = { tab: 'live' }
    if (next.keyword) query.keyword = next.keyword
    if (next.page > 0) query.page = String(next.page)
    router.push({ name: 'PostingList', query })
  }

  const search = () => setQuery({ keyword: keywordInput.value.trim(), page: 0 })
  const pickKeyword = (value: string) =>
    setQuery({ keyword: keyword.value === value ? '' : value, page: 0 })
  const goToPage = (next: number) => {
    if (next >= 0 && next < totalPages.value) setQuery({ keyword: keyword.value, page: next })
  }
  const clearKeyword = () => setQuery({ keyword: '', page: 0 })

  let requestSeq = 0
  async function load() {
    const seq = ++requestSeq
    loading.value = true
    error.value = null
    try {
      const data = await listLivePostings(keyword.value)
      if (seq !== requestSeq) return
      items.value = data.content
      fetchedAt.value = data.fetchedAt
      stale.value = data.stale
      loaded.value = true
    } catch (e) {
      if (seq !== requestSeq) return
      error.value = toApiError(e)
    } finally {
      if (seq === requestSeq) loading.value = false
    }
  }

  // 키워드가 바뀔 때만 다시 부른다(쪽 이동은 이미 받은 목록을 나눠 보여 준다).
  watch(keyword, load, { immediate: true })

  return {
    keyword,
    keywordInput,
    items,
    visible,
    fetchedAt,
    stale,
    loading,
    loaded,
    error,
    currentPage,
    totalPages,
    search,
    pickKeyword,
    goToPage,
    clearKeyword,
    load,
  }
}

/** 서버 fetchedAt(yyyy-MM-ddTHH:mm:ss…)을 "yyyy-MM-dd HH:mm" 으로 줄인다. */
export function formatFetchedAt(value: unknown): string {
  return typeof value === 'string' ? value.slice(0, 16).replace('T', ' ') : ''
}
