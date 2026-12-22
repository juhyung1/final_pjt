import { computed, ref, watch, type Ref } from 'vue'
import { useRoute, useRouter, type LocationQueryRaw } from 'vue-router'
import { filterByPeriod, periodCounts, periodFilterOf } from '../challengePeriod'
import type { ChallengeSummary } from '@/types/challenge'

/** 챌린지 기간 필터. 실험 상태 필터처럼 고른 값을 주소(?period=)에 둬서 새로고침·뒤로 가기에도 유지한다. */
export function useChallengePeriod(items: Ref<ChallengeSummary[]>, loaded: Ref<boolean>) {
  const route = useRoute()
  const router = useRouter()

  // 다른 화면으로 나갈 때는 사라지는 목록이 "전체"로 바뀌지 않게 챌린지 목록 주소일 때만 다시 읽는다.
  const period = ref(periodFilterOf(route.query.period))
  watch(
    () => route.query.period,
    (value) => {
      if (route.name === 'ChallengeList') period.value = periodFilterOf(value)
    },
  )

  const shown = computed(() => filterByPeriod(items.value, period.value))
  // 불러오기 전에는 건수를 모른다(붙이지 않는다).
  const counts = computed<Record<string, number>>(() =>
    loaded.value ? periodCounts(items.value) : {},
  )

  function selectPeriod(value: string) {
    const query: LocationQueryRaw = { ...route.query, period: periodFilterOf(value) }
    if (query.period === '') delete query.period
    router.push({ name: 'ChallengeList', query })
  }

  return { period, shown, counts, selectPeriod }
}
