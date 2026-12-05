import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toApiError } from '@/api/http'
import { getJobRole, getJobRoleBaseline } from '@/api/jobRoles'
import { useAuthStore } from '@/stores/auth'
import type { ApiError } from '@/types/api'
import type { Baseline, JobRole } from '@/types/jobRole'

/**
 * S-18 직무 상세의 상태. 직무 정보는 공개, 기준선 비교는 회원 전용이다.
 * 비회원은 기준선 API 를 부르지 않고 로그인 안내를 보여 준다(부르면 401 로 로그인 화면에 튕긴다).
 */
export function useJobDetail() {
  const route = useRoute()
  const router = useRouter()
  const auth = useAuthStore()

  const id = computed(() => String(route.params.id))
  const role = ref<JobRole | null>(null)
  const loading = ref(false)
  const error = ref<ApiError | null>(null)

  const baseline = ref<Baseline | null>(null)
  const baselineLoading = ref(false)
  const baselineError = ref<ApiError | null>(null)

  const loginTo = computed(() => ({ path: '/login', query: { redirect: route.fullPath } }))

  let roleSeq = 0
  async function load() {
    const seq = ++roleSeq
    loading.value = true
    error.value = null
    try {
      const data = await getJobRole(id.value)
      if (seq !== roleSeq) return
      role.value = data
    } catch (e) {
      if (seq !== roleSeq) return
      role.value = null
      error.value = toApiError(e)
    } finally {
      if (seq === roleSeq) loading.value = false
    }
  }

  let baselineSeq = 0
  async function loadBaseline() {
    const seq = ++baselineSeq
    baseline.value = null
    baselineError.value = null
    // 비회원은 부르지 않는다.
    if (!auth.isLoggedIn) {
      baselineLoading.value = false
      return
    }
    baselineLoading.value = true
    try {
      const data = await getJobRoleBaseline(id.value)
      if (seq !== baselineSeq) return
      baseline.value = data
    } catch (e) {
      if (seq !== baselineSeq) return
      baselineError.value = toApiError(e)
    } finally {
      if (seq === baselineSeq) baselineLoading.value = false
    }
  }

  // 직무 정보가 먼저 보이도록 기준선은 따로 불러온다.
  watch(
    id,
    () => {
      if (route.name !== 'JobDetail') return
      role.value = null
      load()
    },
    { immediate: true },
  )

  watch(
    [id, () => auth.isLoggedIn],
    () => {
      if (route.name !== 'JobDetail') return
      loadBaseline()
    },
    { immediate: true },
  )

  // 출처·기준일 한 줄 요약(제목 아래). 상세한 목록은 맨 아래 "출처·기준일"에 있다.
  const sourceSummary = computed(() => {
    const sources = role.value?.sources ?? []
    const dates = sources.map((s) => s.baseDate).filter((d) => d !== null)
    if (!sources.length) return ''
    const latest = dates.length ? [...dates].sort().at(-1) : null
    return latest ? `출처 ${sources.length}곳 · 기준일 ${latest}` : `출처 ${sources.length}곳`
  })

  function goPostings() {
    router.push({ name: 'PostingList', query: { jobRoleId: id.value } })
  }

  // 아래 두 화면은 회원 전용이라 비회원이 누르면 라우터가 로그인 화면으로 보내고, 로그인 뒤 돌아온다.
  function goGap() {
    router.push({ name: 'JobGap', params: { id: id.value } })
  }

  function goExperiment() {
    router.push({ name: 'ExperimentProposal', query: { jobRoleId: id.value } })
  }

  return {
    auth,
    role,
    loading,
    error,
    baseline,
    baselineLoading,
    baselineError,
    loginTo,
    sourceSummary,
    load,
    loadBaseline,
    goPostings,
    goGap,
    goExperiment,
  }
}
