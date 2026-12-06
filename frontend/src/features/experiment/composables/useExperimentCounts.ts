import { ref } from 'vue'
import { EXPERIMENT_STATUSES, listExperiments } from '@/api/experiments'

/**
 * S-13 상태 필터의 건수("전체 4 · 계획 1 · 진행 중 1 · 완료 1 · 중단 1"). 백엔드에 상태별 건수 API 가 없어서
 * 상태마다 1건짜리 목록을 부르고 totalElements 만 읽는다(5건 호출이 아니라 4건: 전체는 합). 못 읽은 상태는 null 이다.
 */
export function useExperimentCounts() {
  const counts = ref<Record<string, number | null>>({})

  async function loadCounts() {
    const results = await Promise.allSettled(
      EXPERIMENT_STATUSES.map((s) => listExperiments({ status: s.value, page: 0, size: 1 })),
    )
    const next: Record<string, number | null> = {}
    let total: number | null = 0
    results.forEach((result, i) => {
      const value = result.status === 'fulfilled' ? (result.value.totalElements ?? null) : null
      next[EXPERIMENT_STATUSES[i].value] = value
      total = total === null || value === null ? null : total + value
    })
    next[''] = total
    counts.value = next
  }

  return { counts, loadCounts }
}
