import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toApiError } from '@/api/http'
import { seoulToday } from '@/api/challengeStreak'
import { listCompetencies, listExperiences } from '@/api/experiences'
import type { ApiError } from '@/types/api'
import { filterRangeError } from '@/utils/experiencePeriod'
import type { CompetencyOption, Experience } from '@/types/experience'
import type { ExperienceFilters } from '../types/list'

const PAGE_SIZE = 10
const FILTER_KEYS = ['from', 'to', 'type', 'competencyId'] as const

function one(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

/**
 * S-06 경험 기록 목록의 상태와 동작. 필터와 페이지는 주소의 쿼리(?from=&to=&type=&competencyId=&page=)에 둔다.
 * 그래서 새로고침이나 뒤로 가기를 해도 보던 목록으로 돌아온다.
 */
export function useExperienceList() {
  const route = useRoute()
  const router = useRouter()

  const filters = reactive<ExperienceFilters>({ from: '', to: '', type: '', competencyId: '' })
  const page = ref(0)
  const items = ref<Experience[]>([])
  const totalElements = ref(0)
  const loading = ref(false)
  const loaded = ref(false)
  const error = ref<ApiError | null>(null)
  const competencyOptions = ref<CompetencyOption[]>([])

  const totalPages = computed(() => Math.max(1, Math.ceil(totalElements.value / PAGE_SIZE)))
  // 기간 칸은 2000-01-01 ~ 오늘(서울 기준)만 받는다. 직접 친 값과 주소 쿼리 값도 같은 범위로 막는다.
  const rangeError = computed(() => filterRangeError(filters.from, filters.to, seoulToday()))
  // 지금 적용된 필터가 있는지(입력칸이 아니라 주소 기준)
  const hasFilter = computed(() => FILTER_KEYS.some((key) => one(route.query[key]) !== ''))

  function readQuery() {
    for (const key of FILTER_KEYS) filters[key] = one(route.query[key])
    page.value = Math.max(0, Number.parseInt(one(route.query.page), 10) || 0)
  }

  function pushQuery(nextPage: number) {
    const query: Record<string, string> = {}
    for (const key of FILTER_KEYS) if (filters[key] !== '') query[key] = filters[key]
    if (nextPage > 0) query.page = String(nextPage)
    router.push({ name: 'ExperienceList', query })
  }

  function applyFilters() {
    if (rangeError.value) return
    pushQuery(0)
  }

  function resetFilters() {
    router.push({ name: 'ExperienceList' })
  }

  function goToPage(next: number) {
    if (next < 0 || next >= totalPages.value) return
    pushQuery(next)
  }

  let requestSeq = 0
  async function load() {
    const seq = ++requestSeq
    loading.value = true
    error.value = null
    try {
      const data = await listExperiences({
        ...filters,
        page: page.value,
        size: PAGE_SIZE,
        sort: 'doneDate,desc',
      })
      if (seq !== requestSeq) return
      items.value = data.content
      totalElements.value = data.totalElements ?? data.content.length
      loaded.value = true
      // 지워서 쪽수가 줄었을 때처럼 없는 쪽을 보고 있으면 마지막 쪽으로 옮긴다.
      if (data.content.length === 0 && page.value > 0 && totalElements.value > 0) {
        router.replace({ query: { ...route.query, page: String(totalPages.value - 1) } })
      }
    } catch (e) {
      if (seq !== requestSeq) return
      const err = toApiError(e)
      if (err.status === 403) {
        router.push('/')
        return
      }
      error.value = err
    } finally {
      if (seq === requestSeq) loading.value = false
    }
  }

  watch(
    () => route.query,
    () => {
      if (route.name !== 'ExperienceList') return
      readQuery()
      load()
    },
    { immediate: true },
  )

  onMounted(async () => {
    try {
      competencyOptions.value = await listCompetencies()
    } catch {
      // 역량 선택지를 못 받아도 목록은 쓸 수 있다. 역량 필터만 비어 있다.
    }
  })

  return {
    filters,
    page,
    items,
    totalElements,
    totalPages,
    loading,
    loaded,
    error,
    competencyOptions,
    rangeError,
    hasFilter,
    applyFilters,
    resetFilters,
    goToPage,
    load,
  }
}
