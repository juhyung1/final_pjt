import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toApiError } from '@/api/http'
import { listProposals } from '@/api/experiments'
import { getLatestAnalysis } from '@/api/analyses'
import { listJobRoles } from '@/api/jobRoles'
import { useAiJob } from '@/composables/useAiJob'
import type { ApiError } from '@/types/api'
import type { JobRoleOption } from '@/types/experience'
import type { Experiment, Proposal } from '@/types/experiment'
import { shortDate } from '@/utils/analysisEvidence'
import {
  aiJobIdFromQuery,
  queryWithAiJobId,
  queryWithoutAiJobId,
  shouldOpenAiJob,
} from '@/utils/aiJobQuery'
import { readCompetencyHint } from '@/utils/proposalQuery'

const one = (value: unknown): string => (typeof value === 'string' ? value : '')

/**
 * S-12 AI 실험 제안의 상태와 동작. 직무를 고르고 "AI 제안 받기"를 누르면 POST /ai-jobs(EXPERIMENT)로 요청하고,
 * 끝나면 GET /experiment-proposals?aiJobId= 로 제안 카드를 읽는다.
 * 주소 쿼리: ?jobRoleId= 직무 상세·분석에서 넘어올 때 미리 고른 직무, ?aiJobId= 이미 받은 제안,
 * ?competencyId=·competencyName= 경험 공백(S-22)에서 고른 역량(안내 문구로만 쓴다. 제안 요청에는 직무만 간다).
 * 서버가 작업을 접수하면 바로 주소에 aiJobId 를 남겨서, 기다리는 중에 새로고침해도 AI 를 다시 부르지 않고
 * 같은 작업을 GET 으로 읽어 이어서 기다린다(끝났으면 같은 제안을 읽는다). 없는(404)·다른 기능의 작업이면 aiJobId 를 지우고 처음 상태로 돌아간다.
 * 그 GET 이 돌아오기 전(opening)에도 busy 로 보고 새 요청을 막는다. 안 막으면 작업이 아직 idle 인 사이 "AI 제안 받기"가 새 작업·한도를 쓴다.
 */
export function useExperimentProposals() {
  const route = useRoute()
  const router = useRouter()
  const ai = useAiJob()

  const jobRoleId = computed(() =>
    /^\d+$/.test(one(route.query.jobRoleId)) ? one(route.query.jobRoleId) : '',
  )
  const aiJobId = computed(() => aiJobIdFromQuery(route.query.aiJobId))

  const competencyHint = computed(() => readCompetencyHint(route.query))

  // --- 직무 선택지 ---
  const roles = ref<JobRoleOption[]>([])
  const rolesError = ref(false)
  const roleName = computed(
    () => roles.value.find((r) => String(r.id) === jobRoleId.value)?.name ?? '',
  )

  // "12/14 분석 · 백엔드 · 주 120분"의 앞부분: 가장 최근 분석의 기준 날짜. 분석이 없거나 못 읽어도 제안은 받을 수 있다.
  const analysisDate = ref('')

  onMounted(async () => {
    try {
      roles.value = await listJobRoles()
    } catch {
      // 직무 목록을 못 받으면 직무를 고를 수 없어서 제안도 받을 수 없다(백엔드가 직무를 필수로 받는다).
      rolesError.value = true
    }
    try {
      const latest = await getLatestAnalysis()
      analysisDate.value = latest ? shortDate(latest.periodEnd) : ''
    } catch {
      analysisDate.value = ''
    }
  })

  // 주소의 작업을 읽는 중(GET 이 돌아오기 전)
  const opening = ref(false)
  const busy = computed(() => opening.value || ['pending', 'running'].includes(ai.status.value))

  // 직무가 바뀌면 이전 직무로 기억한 요청은 버린다. 안 버리면 [결과 다시 보기]·[다시 시도]가 이전 직무의 요청을 보내 새 직무 이름 아래 이전 제안이 뜬다.
  watch(jobRoleId, () => ai.discard())

  function onRoleChange(value: string | number) {
    if (busy.value) return
    const query = { ...route.query }
    if (value) query.jobRoleId = String(value)
    else delete query.jobRoleId
    // 고른 역량은 이전 직무의 것이라 직무를 바꾸면 버린다.
    delete query.competencyId
    delete query.competencyName
    router.replace({ name: 'ExperimentProposal', query })
  }

  // --- 제안 목록 ---
  const proposals = ref<Proposal[]>([])
  const availableMinutes = ref<number | null>(null)
  const proposalsLoading = ref(false)
  const proposalsLoaded = ref(false)
  const proposalsError = ref<ApiError | null>(null)

  let requestSeq = 0
  async function loadProposals(id: string) {
    const seq = ++requestSeq
    proposalsLoading.value = true
    proposalsError.value = null
    try {
      const data = await listProposals(id)
      if (seq !== requestSeq) return
      proposals.value = data.proposals
      availableMinutes.value = data.availableMinutes
      proposalsLoaded.value = true
    } catch (e) {
      if (seq !== requestSeq) return
      const err = toApiError(e)
      if (err.status === 403) {
        router.push('/')
        return
      }
      proposals.value = []
      proposalsLoaded.value = false
      proposalsError.value = err
    } finally {
      if (seq === requestSeq) proposalsLoading.value = false
    }
  }

  function clearProposals() {
    requestSeq++
    proposals.value = []
    proposalsLoaded.value = false
    proposalsError.value = null
    proposalsLoading.value = false
  }

  // 주소의 작업을 이어 연다. 끝난 작업이면 결과를 받자마자 아래 status 감시가 제안 목록을 읽는다.
  // 없거나(404) 이 화면의 작업이 아니면 aiJobId 를 지우고 처음 상태로 돌아간다. 그 밖의 오류는 목록 오류로 보여 다시 시도할 수 있게 한다.
  let openSeq = 0
  async function openSaved(value: string) {
    const seq = ++openSeq
    ai.discard()
    clearProposals()
    opening.value = true
    try {
      const payload = jobRoleId.value ? { jobRoleId: Number(jobRoleId.value) } : {}
      const opened = await ai.open(
        Number(value),
        'EXPERIMENT',
        payload,
        (job) => job.feature === 'EXPERIMENT',
      )
      if (seq !== openSeq) return
      if (!opened) dropAiJobId()
    } catch (e) {
      if (seq !== openSeq) return
      const err = toApiError(e)
      if (err.status === 403) {
        router.push('/')
        return
      }
      if (err.status === 404) dropAiJobId()
      else proposalsError.value = err
    } finally {
      if (seq === openSeq) opening.value = false
    }
  }

  function dropAiJobId() {
    if (route.name !== 'ExperimentProposal') return
    router.replace({ name: 'ExperimentProposal', query: queryWithoutAiJobId(route.query) })
  }

  // 주소에 aiJobId 가 있고 지금 이 화면이 요청한 작업이 아니면(새로고침·링크·알림으로 들어옴) 그 작업을 읽는다.
  watch(
    aiJobId,
    (value) => {
      if (route.name !== 'ExperimentProposal') return
      if (!value) {
        if (!['pending', 'running'].includes(ai.status.value)) clearProposals()
        return
      }
      if (!shouldOpenAiJob(value, ai.jobId.value)) return
      openSaved(value)
    },
    { immediate: true },
  )

  // 서버가 작업을 접수하면 주소에 id 를 남긴다(기다리는 중 새로고침해도 같은 작업을 이어 간다).
  watch(
    () => ai.jobId.value,
    (id) => {
      if (route.name !== 'ExperimentProposal') return
      const next = queryWithAiJobId(route.query, id)
      if (next) router.replace({ name: 'ExperimentProposal', query: next })
    },
  )

  // --- AI 요청 ---
  function requestProposals() {
    // 직무 없이 요청하면 백엔드가 400 JOB_ROLE_REQUIRED 를 준다. 버튼도 막아 두지만 여기서도 한 번 더 막는다.
    if (busy.value || !jobRoleId.value) return
    clearProposals()
    const query = { ...route.query }
    delete query.aiJobId
    router.replace({ name: 'ExperimentProposal', query })
    ai.start('EXPERIMENT', { jobRoleId: Number(jobRoleId.value) })
  }

  // 작업이 끝나면 제안을 읽는다(주소의 작업 id 는 접수 때 이미 남겼다).
  watch(
    () => ai.status.value,
    (status) => {
      if (status !== 'succeeded' || ai.jobId.value === null) return
      loadProposals(String(ai.jobId.value))
    },
  )

  // 한도 초과(429 AI_RATE_LIMITED) 문구는 AiStatus 가 공통 함수(aiErrorMessage)로 만든다. 여기서 따로 덮어쓰지 않는다.
  const aiError = computed(() => ai.error.value)

  const writeLink = computed(() => ({
    name: 'ExperimentList',
    query: { new: '1', ...(jobRoleId.value ? { jobRoleId: jobRoleId.value } : {}) },
  }))

  function onAccepted(experiment: Experiment) {
    router.push({ name: 'ExperimentDetail', params: { id: experiment.id } })
  }

  const basis = computed(() => {
    if (!roleName.value) return '직무를 고르면 그 직무에 맞춰 제안해요'
    const parts = [roleName.value]
    if (analysisDate.value) parts.unshift(`${analysisDate.value} 분석`)
    if (availableMinutes.value) parts.push(`주 ${availableMinutes.value}분`)
    return parts.join(' · ')
  })

  return {
    ai,
    aiError,
    aiJobId,
    jobRoleId,
    competencyHint,
    roles,
    rolesError,
    busy,
    proposals,
    proposalsLoading,
    proposalsLoaded,
    proposalsError,
    writeLink,
    basis,
    availableMinutes,
    onRoleChange,
    loadProposals,
    openSaved,
    requestProposals,
    onAccepted,
  }
}
