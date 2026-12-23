import { computed, ref, watch } from 'vue'
import { useRoute, useRouter, type LocationQueryRaw } from 'vue-router'
import { toApiError } from '@/api/http'
import { listLivePostings } from '@/api/postings'
import { resetAndReload } from '@/utils/resetAndReload'
import type { ApiError } from '@/types/api'
import type { LivePosting, LiveSort } from '@/types/posting'
import {
  filterLivePostings,
  liveChipRemoval,
  liveConditionChips,
  liveFilterOptions,
  sortLivePostings,
} from '../liveFilter'
import { useScrapSync } from '../scrapSignal'

export const LIVE_PAGE_SIZE = 10

const one = (value: unknown): string => (typeof value === 'string' ? value : '')
const many = (value: unknown): string[] =>
  (Array.isArray(value) ? value : [value]).filter(
    (v): v is string => typeof v === 'string' && v !== '',
  )

interface LiveQuery {
  keyword: string
  page: number
  hire: string[]
  region: string[]
  always: boolean
  sort: LiveSort
}

/**
 * S-19 실시간 공공기관 탭의 상태. 서버는 NCS 정보통신 고정 + 키워드만 받는다(마감 임박순).
 * 키워드(?keyword=)·고용 형태(?hire=)·지역(?region=)·상시채용(?always=true)·정렬(?sort=latest)·쪽(?page=)·달력(?view=calendar)은 주소 쿼리에 둔다.
 * 서버가 한 번에 목록 전체를 주므로 필터·정렬·쪽은 화면에서 거르고 나눈다(liveFilter.ts). 탭을 바꾸면 조건은 버려진다(usePostingList.selectTab).
 */
export function useLivePostings() {
  const route = useRoute()
  const router = useRouter()

  const keyword = computed(() => one(route.query.keyword))
  const page = computed(() => Math.max(0, Number.parseInt(one(route.query.page), 10) || 0))
  const hireTypes = computed(() => many(route.query.hire))
  const regions = computed(() => many(route.query.region))
  const alwaysOpen = computed(() => one(route.query.always) === 'true')
  const sort = computed<LiveSort>(() =>
    one(route.query.sort) === 'latest' ? 'latest' : 'deadline',
  )
  const isCalendar = computed(() => one(route.query.view) === 'calendar')

  const keywordInput = ref(keyword.value)
  watch(keyword, (value) => {
    keywordInput.value = value
  })

  const items = ref<LivePosting[]>([])
  useScrapSync('live', items)
  const fetchedAt = ref<string | null>(null)
  const stale = ref(false)
  const loading = ref(false)
  const loaded = ref(false)
  const error = ref<ApiError | null>(null)

  const conditions = computed(() => ({
    keyword: keyword.value,
    hireTypes: hireTypes.value,
    regions: regions.value,
    alwaysOpen: alwaysOpen.value,
  }))
  const filtered = computed(() =>
    sortLivePostings(filterLivePostings(items.value, conditions.value), sort.value),
  )
  const chips = computed(() => liveConditionChips(conditions.value))
  const hireOptions = computed(() => liveFilterOptions(items.value, 'hireTypes', hireTypes.value))
  const regionOptions = computed(() => liveFilterOptions(items.value, 'regions', regions.value))
  // 검색창 깔때기 버튼에 적는 수: 고른 고용 형태·지역 수(검색어는 빼는 등록 공고와 같은 규칙)
  const filterCount = computed(
    () => hireTypes.value.length + regions.value.length + (alwaysOpen.value ? 1 : 0),
  )

  const totalPages = computed(() => Math.max(1, Math.ceil(filtered.value.length / LIVE_PAGE_SIZE)))
  // 없는 쪽을 가리키는 주소(?page=99)는 마지막 쪽으로 본다.
  const currentPage = computed(() => Math.min(page.value, totalPages.value - 1))
  const visible = computed(() =>
    filtered.value.slice(
      currentPage.value * LIVE_PAGE_SIZE,
      currentPage.value * LIVE_PAGE_SIZE + LIVE_PAGE_SIZE,
    ),
  )

  // 바꾸지 않은 조건은 지금 주소의 값을 이어받는다. 조건이 바뀌면 첫 쪽으로 간다.
  function setQuery(patch: Partial<LiveQuery>) {
    const next: LiveQuery = {
      sort: sort.value,
      keyword: keyword.value,
      hire: hireTypes.value,
      region: regions.value,
      always: alwaysOpen.value,
      page: 0,
      ...patch,
    }
    const query: LocationQueryRaw = { tab: 'live' }
    if (next.keyword) query.keyword = next.keyword
    if (next.hire.length) query.hire = next.hire
    if (next.region.length) query.region = next.region
    if (next.always) query.always = 'true'
    if (next.sort === 'latest') query.sort = next.sort
    if (next.page > 0) query.page = String(next.page)
    if (isCalendar.value) query.view = 'calendar'
    return router.push({ name: 'PostingList', query })
  }

  const search = () => setQuery({ keyword: keywordInput.value.trim() })
  const pickKeyword = (value: string) => setQuery({ keyword: keyword.value === value ? '' : value })
  const goToPage = (next: number) => {
    if (next >= 0 && next < totalPages.value) setQuery({ page: next })
  }
  const clearKeyword = () => setQuery({ keyword: '' })
  const toggleFilter = (key: 'hire' | 'region', value: string, on: boolean) => {
    const current = key === 'hire' ? hireTypes.value : regions.value
    const rest = current.filter((v) => v !== value)
    setQuery({ [key]: on ? [...rest, value] : rest })
  }
  const clearRegions = () => setQuery({ region: [] })
  // 등록 공고의 "필터 초기화"처럼 키워드까지 모두 지운다.
  const toggleAlwaysOpen = (on: boolean) => setQuery({ always: on })
  const resetFilters = () => setQuery({ keyword: '', hire: [], region: [], always: false })
  const setSort = (value: LiveSort) => setQuery({ sort: value })
  const removeChip = (key: string) => {
    const patch = liveChipRemoval(key, conditions.value)
    if (patch) setQuery(patch)
  }
  // 달력은 검색어만 이어받는다(등록 공고와 같다).
  const selectView = (calendar: boolean) =>
    router.push({
      name: 'PostingList',
      query: {
        tab: 'live',
        ...(calendar ? { view: 'calendar' } : {}),
        ...(keyword.value ? { keyword: keyword.value } : {}),
      },
    })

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

  // 검색창의 핏루트 표시: 검색어와 필터를 지우고 목록을 새로 받는다
  function resetAll() {
    keywordInput.value = ''
    return resetAndReload(() => keyword.value, resetFilters, load)
  }

  // 키워드가 바뀔 때만 다시 부른다(쪽 이동은 이미 받은 목록을 나눠 보여 준다).
  watch(keyword, load, { immediate: true })

  return {
    keyword,
    keywordInput,
    items,
    filtered,
    visible,
    hireTypes,
    regions,
    alwaysOpen,
    hireOptions,
    regionOptions,
    filterCount,
    chips,
    sort,
    isCalendar,
    setSort,
    removeChip,
    selectView,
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
    toggleFilter,
    clearRegions,
    toggleAlwaysOpen,
    resetFilters,
    resetAll,
    load,
  }
}

/** 서버 fetchedAt(yyyy-MM-ddTHH:mm:ss…)을 "yyyy-MM-dd HH:mm" 으로 줄인다. */
export function formatFetchedAt(value: unknown): string {
  return typeof value === 'string' ? value.slice(0, 16).replace('T', ' ') : ''
}
