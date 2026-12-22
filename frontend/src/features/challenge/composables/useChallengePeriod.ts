import { computed, ref, watch, type Ref } from 'vue'
import { useRoute, useRouter, type LocationQueryRaw } from 'vue-router'
import {
  challengePageOf,
  filterByPeriod,
  periodCounts,
  periodFilterOf,
  sliceChallengePage,
} from '../challengePeriod'
import type { ChallengeSummary } from '@/types/challenge'

/**
 * 챌린지 기간 필터와 쪽. 실험 상태 필터처럼 고른 값을 주소(?period=·?page=)에 둬서 새로고침·뒤로 가기에도 유지한다.
 * 서버가 전체를 한 번에 주므로 화면에서 거르고 12개씩 자른다.
 */
export function useChallengePeriod(items: Ref<ChallengeSummary[]>, loaded: Ref<boolean>) {
  const route = useRoute()
  const router = useRouter()

  // 다른 화면으로 나갈 때는 사라지는 목록이 "전체" 첫 쪽으로 바뀌지 않게 챌린지 목록 주소일 때만 다시 읽는다.
  const period = ref(periodFilterOf(route.query.period))
  const askedPage = ref(challengePageOf(route.query.page))
  watch(
    () => [route.query.period, route.query.page],
    ([nextPeriod, nextPage]) => {
      if (route.name !== 'ChallengeList') return
      period.value = periodFilterOf(nextPeriod)
      askedPage.value = challengePageOf(nextPage)
    },
  )

  const paged = computed(() =>
    sliceChallengePage(filterByPeriod(items.value, period.value), askedPage.value),
  )
  const shown = computed(() => paged.value.items)
  const page = computed(() => paged.value.page)
  const totalPages = computed(() => paged.value.totalPages)
  // 불러오기 전에는 건수를 모른다(붙이지 않는다).
  const counts = computed<Record<string, number>>(() =>
    loaded.value ? periodCounts(items.value) : {},
  )

  // 기간을 바꾸면 첫 쪽부터 본다.
  function selectPeriod(value: string) {
    const query: LocationQueryRaw = { ...route.query, period: periodFilterOf(value) }
    if (query.period === '') delete query.period
    delete query.page
    router.push({ name: 'ChallengeList', query })
  }

  function goToPage(next: number) {
    const query: LocationQueryRaw = { ...route.query, page: String(next) }
    if (next <= 0) delete query.page
    router.push({ name: 'ChallengeList', query })
  }

  return { period, shown, page, totalPages, counts, selectPeriod, goToPage }
}
