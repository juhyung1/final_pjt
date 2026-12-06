import { computed, ref, watch } from 'vue'
import { listAnalyses } from '@/api/analyses'
import { HISTORY_PAGE_SIZE, buildTimeline, readAllPages } from '@/api/analysisTimeline'
import { listExperiments } from '@/api/experiments'
import { toApiError } from '@/api/http'
import type { AnalysisHistoryItem, TimelineExperiment } from '@/types/analysis'
import type { ApiError } from '@/types/api'

/**
 * S-16 "변화 흐름" 카드의 데이터. 분석 이력(GET /analyses)과 실험 목록(GET /experiments)을 읽어
 * 직무 하나의 타임라인을 계산한다. 위쪽 전후 비교와 요청이 따로라서 이 카드가 실패해도 비교는 그대로 보인다.
 * 직무·실험이 바뀌면 이전 결과를 지우고, 재분석이 끝나(afterSnapshotId 만 바뀜) 다시 읽을 때는 보던 화면을 둔다.
 */
export function useAnalysisTimeline(
  jobRoleId: () => number,
  experimentId: () => number | string | null,
  afterSnapshotId: () => number | null,
) {
  const loading = ref(false)
  const error = ref<ApiError | null>(null)
  const analyses = ref<AnalysisHistoryItem[]>([])
  const experiments = ref<TimelineExperiment[]>([])
  const truncated = ref(false)
  const loaded = ref(false)

  let requestSeq = 0
  async function load() {
    const seq = ++requestSeq
    loading.value = true
    error.value = null
    try {
      const [history, experimentRows] = await Promise.all([
        readAllPages((page) => listAnalyses({ page, size: HISTORY_PAGE_SIZE })),
        readAllPages<TimelineExperiment>((page) =>
          listExperiments({ page, size: HISTORY_PAGE_SIZE }),
        ),
      ])
      if (seq !== requestSeq) return
      analyses.value = history.items
      truncated.value = history.truncated
      experiments.value = experimentRows.items
      loaded.value = true
    } catch (e) {
      if (seq !== requestSeq) return
      error.value = toApiError(e)
    } finally {
      if (seq === requestSeq) loading.value = false
    }
  }

  watch(
    () => [jobRoleId(), experimentId(), afterSnapshotId()] as const,
    (now, before) => {
      if (!before || now[0] !== before[0] || now[1] !== before[1]) {
        loaded.value = false
        analyses.value = []
        experiments.value = []
      }
      load()
    },
    { immediate: true },
  )

  const timeline = computed(() =>
    buildTimeline({
      analyses: analyses.value,
      experiments: experiments.value,
      jobRoleId: jobRoleId(),
      currentExperimentId: experimentId(),
    }),
  )

  return { loading, error, loaded, truncated, timeline, load }
}
