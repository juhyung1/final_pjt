import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toApiError } from '@/api/http'
import { getCompare, hasAnyChange, holdReasonText, quadrantInfo, scoreText } from '@/api/compare'
import { getExperiment } from '@/api/experiments'
import type { ApiError } from '@/types/api'
import type { Compare, CompareEvidence, CompareSnapshot, Pair } from '@/types/compare'
import type { Experiment } from '@/types/experiment'
import type { CompareRow } from '../types/view'

/** 비교할 수 없는 이유: 'reanalyzing'(회고 후 분석이 아직 없음) | 'no-before'(시작 전 분석이 없음) | ''(비교 가능) */
export type CompareBlocked = 'reanalyzing' | 'no-before' | ''

// 분석 뒤에 근거 기록을 고치면 STALE, 지우면 INVALIDATED 가 된다.
const UNRELIABLE = ['STALE', 'INVALIDATED']

function pick(pair: Pair<number | null>) {
  return { before: scoreText(pair.before), after: scoreText(pair.after) }
}

/** 분석 기간을 "MM/DD~MM/DD" 로. 기간이 없으면 빈 문자열. */
export function periodText(snapshot: CompareSnapshot | null | undefined): string {
  const fmt = (text: string) => text.slice(5, 10).replace('-', '/')
  return snapshot?.periodStart && snapshot.periodEnd
    ? `${fmt(snapshot.periodStart)}~${fmt(snapshot.periodEnd)}`
    : ''
}

/**
 * S-16 전후 비교의 데이터. 실험의 시작 전 분석(beforeSnapshotId)과 회고 후 분석(afterSnapshotId)을
 * GET /analyses/compare?before=&after= 로 비교해서 이 실험 직무의 두 축 점수·4분면·새 근거를 만든다.
 * 완료되지 않은 실험이면 S-14 로 보낸다. 회고 후 분석이 아직 없으면 blocked 가 'reanalyzing' 이다.
 */
export function useExperimentCompare() {
  const route = useRoute()
  const router = useRouter()

  const id = computed(() => String(route.params.id))
  const experiment = ref<Experiment | null>(null)
  const compare = ref<Compare | null>(null)
  const loading = ref(false)
  const error = ref<ApiError | null>(null)

  const blocked = computed<CompareBlocked>(() => {
    if (!experiment.value) return ''
    if (experiment.value.afterSnapshotId === null) return 'reanalyzing'
    if (experiment.value.beforeSnapshotId === null) return 'no-before'
    return ''
  })

  let requestSeq = 0
  async function load() {
    const seq = ++requestSeq
    loading.value = true
    error.value = null
    try {
      const data = await getExperiment(id.value)
      if (seq !== requestSeq) return
      // 완료된 실험만 전후를 비교한다. 상태별 안내는 상세 화면(S-14)이 한다.
      if (data.status !== 'COMPLETED') {
        router.replace({ name: 'ExperimentDetail', params: { id: id.value } })
        return
      }
      experiment.value = data
      compare.value = null
      if (data.beforeSnapshotId === null || data.afterSnapshotId === null) return
      const result = await getCompare(
        data.beforeSnapshotId,
        data.afterSnapshotId,
        data.jobRoleId ?? '',
      )
      if (seq !== requestSeq) return
      compare.value = result
    } catch (e) {
      if (seq !== requestSeq) return
      const err = toApiError(e)
      if (err.status === 403) {
        router.push('/')
        return
      }
      compare.value = null
      error.value = err
    } finally {
      if (seq === requestSeq) loading.value = false
    }
  }

  watch(
    id,
    () => {
      if (route.name !== 'ExperimentCompare') return
      // 다른 실험으로 바뀌면 이전 실험과 비교 결과를 바로 지운다.
      experiment.value = null
      compare.value = null
      load()
    },
    { immediate: true },
  )

  const changed = computed(() => (compare.value ? hasAnyChange(compare.value) : false))
  const role = computed(() => compare.value?.role ?? null)

  const rows = computed<CompareRow[]>(() => {
    const r = role.value
    if (!r) return []
    return [
      { key: 'experience', label: '해본 정도', ...pick(r.experience), change: r.experienceChange },
      {
        key: 'preference',
        label: '다시 하고 싶은 정도',
        ...pick(r.preference),
        change: r.preferenceChange,
      },
    ]
  })

  // 점수가 미확인인 이유. 전·후 이유가 같으면 한 번만 보여 준다.
  const holdNotes = computed(() => {
    const hold = role.value?.holdReason
    if (!hold) return []
    const before = holdReasonText(hold.before)
    const after = holdReasonText(hold.after)
    if (before && before === after) return [before]
    return [before && `전: ${before}`, after && `후: ${after}`].filter(Boolean)
  })

  // 전·후 어느 쪽이든 분석 뒤에 기록이 바뀌었으면 저장된 점수와 새 근거가 지금 기록과 다를 수 있어서 안내한다.
  const unreliable = computed(() =>
    [compare.value?.before?.status, compare.value?.after?.status].some(
      (s) => s !== undefined && UNRELIABLE.includes(s),
    ),
  )

  const beforeQuadrant = computed(() => quadrantInfo(role.value?.quadrant.before))
  const afterQuadrant = computed(() => quadrantInfo(role.value?.quadrant.after))

  // 새 근거를 눌렀을 때 가는 곳: 경험·체크인은 경험 상세(S-08), 회고는 실험 상세(S-14).
  function evidenceLink(item: CompareEvidence) {
    if (item.sourceType === 'RETRO' && item.experimentId) {
      return { name: 'ExperimentDetail', params: { id: item.experimentId } }
    }
    if (item.experienceId) return { name: 'ExperienceDetail', params: { id: item.experienceId } }
    return null
  }

  const proposalLink = computed(() => ({
    name: 'ExperimentProposal',
    query: experiment.value?.jobRoleId ? { jobRoleId: String(experiment.value.jobRoleId) } : {},
  }))

  // S-28 역할 희망 카드: 이 실험의 직무와 실험을 미리 고른 채로 연다.
  const roleCardLink = computed(() => ({
    name: 'RoleCard',
    query: {
      ...(experiment.value?.jobRoleId ? { jobRoleId: String(experiment.value.jobRoleId) } : {}),
      experimentId: id.value,
    },
  }))

  return {
    id,
    experiment,
    compare,
    loading,
    error,
    blocked,
    changed,
    role,
    rows,
    holdNotes,
    unreliable,
    beforeQuadrant,
    afterQuadrant,
    proposalLink,
    roleCardLink,
    load,
    evidenceLink,
  }
}
