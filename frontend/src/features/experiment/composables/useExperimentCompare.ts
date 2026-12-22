import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toApiError } from '@/api/http'
import { getCompare, hasAnyChange, holdReasonText } from '@/api/compare'
import { getExperiment } from '@/api/experiments'
import type { ApiError } from '@/types/api'
import type { Compare, CompareEvidence, CompareSnapshot } from '@/types/compare'
import type { Experiment } from '@/types/experiment'
import { useAfterRebuild } from './useAfterRebuild'

/** 비교할 수 없는 이유: 'reanalyzing'(회고 후 분석이 아직 없음) | 'no-before'(시작 전 분석이 없음) | ''(비교 가능) */
export type CompareBlocked = 'reanalyzing' | 'no-before' | ''

// 분석 뒤에 근거 기록을 고치면 STALE, 지우면 INVALIDATED 가 된다.
const UNRELIABLE = ['STALE', 'INVALIDATED']

/** 분석 기간을 "MM/DD - MM/DD"(Figma 칩 "전 12/01 - 12/14")로. 기간이 없으면 빈 문자열. */
export function periodText(snapshot: CompareSnapshot | null | undefined): string {
  const fmt = (text: string) => text.slice(5, 10).replace('-', '/')
  return snapshot?.periodStart && snapshot.periodEnd
    ? `${fmt(snapshot.periodStart)} - ${fmt(snapshot.periodEnd)}`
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

  // 경험 기록 뒤 회고 후 분석 다시 만들기가 실패해서 돌아왔으면(?recompare=failed) 다시 시도 버튼을 보인다. 한 번 읽고 주소에서 지운다.
  const rebuildFailed = ref(false)
  watch(
    () => route.query.recompare,
    (value) => {
      if (value !== 'failed' || route.name !== 'ExperimentCompare') return
      rebuildFailed.value = true
      router.replace({ query: {} })
    },
    { immediate: true },
  )
  const afterRebuild = useAfterRebuild()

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
      if (data.beforeSnapshotId === null || data.afterSnapshotId === null) {
        compare.value = null
        return
      }
      // 같은 실험을 다시 읽는 동안에는 보던 비교를 둔다. 지우면 화면이 짧아져 스크롤이 위로 튄다(다른 실험이면 아래 watch 가 지운다).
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
  const roles = computed(() => compare.value?.roles ?? [])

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

  // 회고 후 분석이 오래됐으면(경험·체크아웃을 더한 뒤) 새 기록을 넣어 다시 만들 수 있다. 실패한 채 돌아왔을 때도 같은 버튼으로 다시 시도한다.
  const canRecompare = computed(
    () => rebuildFailed.value || compare.value?.after?.status === 'STALE',
  )

  /** "새 기록 반영해 다시 비교": 회고 후 분석을 다시 만들고 비교를 새로 읽는다. 실패하면 문구를 남기고 버튼을 그대로 둔다. */
  async function recompare() {
    const ok = await afterRebuild.rebuild(id.value)
    if (ok) rebuildFailed.value = false
    await load()
  }

  // 새 근거를 눌렀을 때 가는 곳: 경험·체크아웃은 경험 상세(S-08), 회고는 실험 상세(S-14).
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
    roles,
    holdNotes,
    unreliable,
    canRecompare,
    recompare,
    recompareBusy: afterRebuild.rebuilding,
    recompareError: afterRebuild.error,
    rebuildFailed,
    proposalLink,
    roleCardLink,
    load,
    evidenceLink,
  }
}
