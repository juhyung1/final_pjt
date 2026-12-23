import { computed, ref, watch } from 'vue'
import { getLatestAnalysis } from '@/api/analyses'
import { listExperiments } from '@/api/experiments'
import { toApiError } from '@/api/http'
import { loadExperiences } from '@/features/progress/loadExperiences'
import { useAuthStore } from '@/stores/auth'
import type { ApiError } from '@/types/api'
import type { Experience } from '@/types/experience'
import type { JobRole } from '@/types/jobRole'
import { competencyFits } from '../jobFit'

// 백엔드가 쪽당 50건까지 준다. 실험은 최대 10쪽(500건)까지 센다.
const PAGE_SIZE = 50
const MAX_PAGES = 10

/** 실험 목록 API 에 직무 조건이 없어 모두 읽고, 셀 때 jobRoleId 로 고른다. */
async function loadExperimentRoles(): Promise<(number | null)[]> {
  const roles: (number | null)[] = []
  for (let page = 0; page < MAX_PAGES; page++) {
    const data = await listExperiments({ page, size: PAGE_SIZE })
    roles.push(...data.content.map((e) => e.jobRoleId))
    if (data.content.length < PAGE_SIZE) break
  }
  return roles
}

/** 직무와 내 기록 견주기(회원 전용). 내 기록은 직무와 상관없이 같아 한 번만 읽고, 직무가 바뀌면 다시 세기만 한다. */
export function useJobFit(getRole: () => JobRole) {
  const auth = useAuthStore()
  const experiences = ref<Experience[] | null>(null)
  const experimentRoles = ref<(number | null)[]>([])
  const scores = ref<Map<number, number | null>>(new Map())
  const loading = ref(false)
  const error = ref<ApiError | null>(null)
  let seq = 0

  async function load() {
    const mySeq = ++seq
    experiences.value = null
    error.value = null
    // 비회원은 부르지 않는다(부르면 401 로 로그인 화면에 튕긴다)
    if (!auth.isLoggedIn) {
      loading.value = false
      return
    }
    loading.value = true
    try {
      const [mine, roles, analysis] = await Promise.all([
        loadExperiences(),
        loadExperimentRoles(),
        getLatestAnalysis(),
      ])
      if (mySeq !== seq) return
      experiences.value = mine
      experimentRoles.value = roles
      scores.value = new Map(analysis?.scores.map((s) => [s.jobRoleId, s.experienceScore]))
    } catch (e) {
      if (mySeq === seq) error.value = toApiError(e)
    } finally {
      if (mySeq === seq) loading.value = false
    }
  }
  watch(() => auth.isLoggedIn, load, { immediate: true })

  const fits = computed(() => competencyFits(getRole().coreCompetencies, experiences.value ?? []))
  const matched = computed(() => fits.value.filter((fit) => fit.experiences.length).length)
  const score = computed(() => scores.value.get(getRole().id) ?? null)
  const experimentCount = computed(
    () => experimentRoles.value.filter((id) => id === getRole().id).length,
  )

  return { auth, loading, error, load, fits, matched, score, experimentCount }
}
