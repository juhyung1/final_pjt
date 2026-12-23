import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { getLatestAnalysis, statusOf } from '@/api/analyses'
import { listExperiments } from '@/api/experiments'
import { toApiError } from '@/api/http'
import { useAuthStore } from '@/stores/auth'
import type { Analysis } from '@/types/analysis'
import { applyPrintPage, removePrintPage } from '@/utils/printPage'
import { stampPrintTime } from '@/utils/printStamp'
import type { ApiError } from '@/types/api'
import type { Experiment } from '@/types/experiment'
import { useRoleSkills } from './useRoleSkills'
import type { CompletedExperiment, ExperimentChoice, RoleOption } from '../types/view'

/** 카드에 넣을 수 있는 직무 수. */
export const MAX_ROLES = 2

function positiveInt(value: unknown): number | null {
  return typeof value === 'string' && /^\d+$/.test(value) && Number(value) > 0
    ? Number(value)
    : null
}

/**
 * S-28 직무 희망 카드 (JL17, A안). 저장 없이 최신 분석과 완료한 실험으로 카드를 그리고, 이미지·인쇄로 공유한다(이미지는 useRoleCardExport).
 * 새 API가 없다: GET /analyses/latest, GET /analyses/{id}/roles/{jobRoleId}/evidence, GET /experiments?status=COMPLETED, 닉네임은 로그인 정보를 쓴다.
 * 주소 쿼리: jobRoleId(미리 고를 직무), experimentId(미리 고를 실험). 둘 다 없어도 된다.
 */
export function useRoleCard() {
  const route = useRoute()
  const auth = useAuthStore()

  const analysis = ref<Analysis | null>(null)
  const experiments = ref<Experiment[]>([]) // 완료한 실험(회고 있는 것)
  const loading = ref(false)
  const loaded = ref(false)
  const error = ref<ApiError | null>(null) // 분석을 못 불러온 오류. 화면 전체를 대신한다
  const experimentsError = ref<ApiError | null>(null) // 실험만 못 불러온 오류. 실험 없이 카드는 만들 수 있다
  const selectedIds = ref<number[]>([])
  const experimentChoice = ref<ExperimentChoice>('auto')
  const showNickname = ref(false) // 기본 숨김. 체크하면 카드에 닉네임을 쓴다

  const queryRoleId = computed(() => positiveInt(route.query.jobRoleId))
  const queryExperimentId = computed(() => positiveInt(route.query.experimentId))

  const isCurrent = computed(() => analysis.value?.status === 'CURRENT')
  const statusView = computed(() => (analysis.value ? statusOf(analysis.value.status) : null))

  // 두 축이 모두 미확인인 직무는 카드에 쓸 값이 없어 고를 수 없다.
  const roleOptions = computed<RoleOption[]>(() =>
    (analysis.value?.scores ?? []).map((score) => ({
      ...score,
      selectable: score.experienceScore !== null || score.preferenceScore !== null,
    })),
  )
  const hasSelectable = computed(() => roleOptions.value.some((r) => r.selectable))
  // 고른 순서가 아니라 분석의 직무 순서로 둔다. 먼저 고른 직무가 앞에 와서 우열처럼 읽히지 않게 한다.
  const selectedRoles = computed(() =>
    roleOptions.value.filter((r) => r.selectable && selectedIds.value.includes(r.jobRoleId)),
  )

  // 완료일은 회고를 저장한 날짜다. 같은 날 여러 건이면 시각까지 비교해야 하므로
  // 정렬은 회고 저장 시각 전체로 하고, 날짜 자르기는 보여 줄 때만 한다.
  const completedExperiments = computed<CompletedExperiment[]>(() =>
    experiments.value
      .map((e) => {
        const completedAt = e.retrospective?.createdAt ?? ''
        return { ...e, completedAt, completedDate: completedAt.slice(0, 10) }
      })
      .sort((a, b) => b.completedAt.localeCompare(a.completedAt) || b.id - a.id),
  )
  const experimentOptions = computed(() =>
    completedExperiments.value.filter(
      (e) => e.jobRoleId !== null && selectedIds.value.includes(e.jobRoleId),
    ),
  )
  const chosenExperiment = computed(() => {
    const options = experimentOptions.value
    if (experimentChoice.value === null) return null
    if (experimentChoice.value !== 'auto') {
      const picked = options.find((e) => e.id === experimentChoice.value)
      if (picked) return picked
    }
    return options[0] ?? null
  })

  const cardExperiment = computed(() =>
    chosenExperiment.value
      ? {
          task: chosenExperiment.value.task,
          budgetMinutes: chosenExperiment.value.budgetMinutes,
          completedDate: chosenExperiment.value.completedDate,
        }
      : null,
  )
  const cardNickname = computed(() => (showNickname.value ? (auth.user?.nickname ?? '') : ''))
  const canPrint = computed(() => isCurrent.value && selectedRoles.value.length > 0)

  // 카드의 역량 칩. 최신 분석일 때만 읽는다(카드를 그리지 않는 상태에서는 요청하지 않는다).
  const { skills, loading: skillsLoading } = useRoleSkills(
    () => (isCurrent.value ? (analysis.value?.id ?? null) : null),
    () => selectedIds.value,
  )

  /** 고르기 칸(slot 0·1)의 직무를 바꾼다. null 은 그 칸을 비운다(둘째 칸의 "넣지 않음"). */
  function pickRole(slot: number, id: number | null) {
    const next = [...selectedIds.value]
    if (id === null) next.splice(slot, 1)
    else if (!next.includes(id)) next[slot] = id
    selectedIds.value = next.slice(0, MAX_ROLES)
  }

  function pickExperiment(value: ExperimentChoice) {
    experimentChoice.value = value
  }

  // 주소로 받은 직무·실험을 미리 고른다. 없거나 고를 수 없으면 값이 있는 첫 직무를 고른다.
  function applyDefaults() {
    const options = roleOptions.value.filter((r) => r.selectable)
    const wanted: number[] = []
    const queryRole = queryRoleId.value
    const queryExperiment = queryExperimentId.value
    if (queryRole && options.some((r) => r.jobRoleId === queryRole)) {
      wanted.push(queryRole)
    } else if (queryExperiment) {
      const exp = experiments.value.find((e) => e.id === queryExperiment)
      const expRoleId = exp?.jobRoleId ?? null
      if (expRoleId !== null && options.some((r) => r.jobRoleId === expRoleId))
        wanted.push(expRoleId)
    }
    const first = options[0]
    if (wanted.length === 0 && first) wanted.push(first.jobRoleId)
    selectedIds.value = wanted
    const exp = experiments.value.find((e) => e.id === queryExperiment)
    experimentChoice.value =
      exp && exp.jobRoleId !== null && wanted.includes(exp.jobRoleId) ? exp.id : 'auto'
  }

  // 번호표: 다시 불러오는 동안 먼저 보낸 요청의 응답은 버린다.
  let requestSeq = 0
  async function load() {
    const seq = ++requestSeq
    loading.value = true
    error.value = null
    experimentsError.value = null
    try {
      const [analysisResult, experimentResult] = await Promise.allSettled([
        getLatestAnalysis(),
        listExperiments({ status: 'COMPLETED', page: 0, size: 50 }),
      ])
      if (seq !== requestSeq) return
      if (analysisResult.status === 'rejected') throw analysisResult.reason
      analysis.value = analysisResult.value
      if (experimentResult.status === 'fulfilled') {
        experiments.value = experimentResult.value.content
      } else {
        experiments.value = []
        experimentsError.value = toApiError(experimentResult.reason)
      }
      applyDefaults()
    } catch (e) {
      if (seq !== requestSeq) return
      analysis.value = null
      error.value = toApiError(e)
    } finally {
      if (seq === requestSeq) {
        loading.value = false
        loaded.value = true
      }
    }
  }

  onMounted(load)

  // 인쇄 용지(A4·여백 0)는 이 화면이 열려 있는 동안만 적용한다. 다른 화면 인쇄에 남지 않게 떠날 때 뗀다.
  onMounted(applyPrintPage)
  onBeforeUnmount(() => removePrintPage())

  // 인쇄 머리글의 시각: 인쇄 버튼이든 Ctrl+P 든 브라우저가 미리보기를 그리기 직전(beforeprint)에 DOM 에 바로 쓴다.
  const printStampEl = ref<HTMLTimeElement | null>(null)
  const stampNow = () => stampPrintTime(printStampEl.value)
  onMounted(() => window.addEventListener('beforeprint', stampNow))
  onBeforeUnmount(() => window.removeEventListener('beforeprint', stampNow))

  // 같은 화면에서 주소 쿼리만 바뀌어도 기본 선택을 다시 맞춘다.
  watch([queryRoleId, queryExperimentId], () => {
    if (loaded.value && analysis.value) applyDefaults()
  })

  function printCard() {
    window.print()
  }

  return {
    analysis,
    loading,
    loaded,
    error,
    experimentsError,
    selectedIds,
    showNickname,
    printStampEl,
    isCurrent,
    statusView,
    roleOptions,
    hasSelectable,
    selectedRoles,
    experimentOptions,
    chosenExperiment,
    cardExperiment,
    cardNickname,
    canPrint,
    skills,
    skillsLoading,
    load,
    pickRole,
    pickExperiment,
    printCard,
  }
}
