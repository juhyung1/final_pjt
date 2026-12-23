import { computed, ref } from 'vue'
import { seoulToday } from '@/api/challengeStreak'
import { listExperiments } from '@/api/experiments'
import { monthlyCounts } from '@/utils/monthlyCounts'

const PAGE_SIZE = 50

/**
 * S-13 "월별 완료" 막대. 목록은 10개씩 오므로 완료한 실험만 따로 모두 불러와 회고 저장일로 센다.
 * 못 불러오면 months 가 null 이라 그래프를 그리지 않는다(목록은 그대로 쓴다).
 */
export function useMonthlyCompletions() {
  const dates = ref<(string | null | undefined)[] | null>(null)
  const months = computed(() => (dates.value ? monthlyCounts(dates.value, seoulToday()) : null))

  async function load() {
    try {
      const found: (string | null | undefined)[] = []
      for (let page = 0; ; page++) {
        const data = await listExperiments({ status: 'COMPLETED', page, size: PAGE_SIZE })
        found.push(...data.content.map((item) => item.retrospective?.createdAt))
        if (!data.content.length || (page + 1) * PAGE_SIZE >= (data.totalElements ?? 0)) break
      }
      dates.value = found
    } catch {
      dates.value = null
    }
  }

  return { months, load }
}
