import { computed, ref, watch } from 'vue'
import { useRoute, useRouter, type LocationQueryRaw } from 'vue-router'
import { toApiError } from '@/api/http'
import { EXPERIMENT_STATUSES, listExperiments } from '@/api/experiments'
import type { ApiError } from '@/types/api'
import type { Experiment } from '@/types/experiment'
import { useExperimentCounts } from './useExperimentCounts'

export const PAGE_SIZE = 10

const one = (value: unknown): string => (typeof value === 'string' ? value : '')

/**
 * S-13 실험 목록의 상태와 동작. 상태 탭(?status=)과 쪽(?page=)은 주소의 쿼리에 둬서 새로고침·뒤로 가기에도 유지한다.
 * S-12 의 "직접 작성하기"는 ?new=1(&jobRoleId=)로 넘어와 작성 모달을 연다. 한 번 읽고 주소에서 지운다.
 */
export function useExperimentList() {
  const route = useRoute()
  const router = useRouter()

  const { counts, loadCounts } = useExperimentCounts()
  const items = ref<Experiment[]>([])
  const totalElements = ref(0)
  const loading = ref(false)
  const loaded = ref(false)
  const error = ref<ApiError | null>(null)

  const status = computed(() => {
    const value = one(route.query.status)
    return EXPERIMENT_STATUSES.some((s) => s.value === value) ? value : ''
  })
  const page = computed(() => Math.max(0, Number.parseInt(one(route.query.page), 10) || 0))
  const totalPages = computed(() => Math.max(1, Math.ceil(totalElements.value / PAGE_SIZE)))

  function setQuery(patch: Record<string, string>) {
    const query: LocationQueryRaw = { ...route.query, ...patch }
    for (const key of Object.keys(query)) {
      if (query[key] === '' || query[key] === null) delete query[key]
    }
    router.push({ name: 'ExperimentList', query })
  }

  const selectStatus = (value: string) => setQuery({ status: value, page: '' })
  const goToPage = (next: number) => {
    if (next >= 0 && next < totalPages.value) setQuery({ page: next > 0 ? String(next) : '' })
  }

  // --- 직접 작성 모달 ---
  const formOpen = ref(false)
  const defaultJobRoleId = ref<string | null>(null)

  if (route.query.new === '1') {
    defaultJobRoleId.value = one(route.query.jobRoleId) || null
    formOpen.value = true
    const rest = { ...route.query }
    delete rest.new
    delete rest.jobRoleId
    router.replace({ name: 'ExperimentList', query: rest })
  }

  function openForm() {
    defaultJobRoleId.value = null
    formOpen.value = true
  }

  function onSaved(experiment: Experiment) {
    router.push({ name: 'ExperimentDetail', params: { id: experiment.id } })
  }

  let requestSeq = 0
  async function load() {
    const seq = ++requestSeq
    loading.value = true
    error.value = null
    // 목록과 나란히 부른다. 목록 뒤에 부르면 목록이 나온 뒤에도 실험 현황 칸만 스켈레톤으로 남는다.
    loadCounts()
    try {
      const data = await listExperiments({
        status: status.value,
        page: page.value,
        size: PAGE_SIZE,
      })
      if (seq !== requestSeq) return
      items.value = data.content
      totalElements.value = data.totalElements ?? data.content.length
      loaded.value = true
      // 지워서 쪽수가 줄었을 때처럼 없는 쪽을 보고 있으면 마지막 쪽으로 옮긴다.
      if (data.content.length === 0 && page.value > 0 && totalElements.value > 0) {
        router.replace({
          name: 'ExperimentList',
          query: { ...route.query, page: String(totalPages.value - 1) },
        })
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

  // 상태·쪽이 바뀔 때만 다시 부른다(모달 쿼리를 지우는 것으로는 부르지 않는다).
  watch(
    () => `${status.value}|${page.value}`,
    () => {
      if (route.name === 'ExperimentList') load()
    },
    { immediate: true },
  )

  return {
    items,
    totalElements,
    counts,
    loading,
    loaded,
    error,
    status,
    page,
    totalPages,
    formOpen,
    defaultJobRoleId,
    selectStatus,
    goToPage,
    openForm,
    onSaved,
    load,
  }
}
