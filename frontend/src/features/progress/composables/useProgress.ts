import { computed, ref } from 'vue'
import { toApiError } from '@/api/http'
import { listCheckins } from '@/api/checkins'
import type { ApiError } from '@/types/api'
import type { Checkin, Experience } from '@/types/experience'
import { useQueryState } from '@/composables/useQueryState'
import { parseOneOf } from '@/utils/queryState'
import { loadExperiences } from '../loadExperiences'
import type { ProgressTab } from '../types/progress'
import { rankWishes } from '../wishRanking'

// 경험과 같은 500건(쪽당 50)까지 읽는다. 적게 읽으면 오래된 경험의 점수가 순위에서 빠진다.
const CHECKIN_PAGES = 10

/**
 * WF28 진행 기록. 경험 기록(GET /experiences)은 "활동 기록" 잔디가, 체크아웃(GET /checkins)의 다시 하고 싶은 정도는
 * "또 하고 싶었던 일" 순위가 쓴다.
 */
export function useProgress() {
  // 탭은 주소의 ?tab= 에 둔다(새로고침·뒤로 가기 때 같은 탭). 기본 탭(활동 기록)이면 주소에서 지운다.
  const tab = useQueryState<ProgressTab>('tab', {
    fallback: 'activity',
    parse: (raw) => parseOneOf<ProgressTab>(raw, ['activity', 'preference'], 'activity'),
    serialize: String,
  })
  const experiences = ref<Experience[]>([])
  const checkins = ref<Checkin[]>([])
  const loading = ref(false)
  const error = ref<ApiError | null>(null)
  const wishes = computed(() => rankWishes(experiences.value, checkins.value))

  async function load() {
    loading.value = true
    error.value = null
    try {
      experiences.value = await loadExperiences()
      checkins.value = await listCheckins({ maxPages: CHECKIN_PAGES })
    } catch (e) {
      error.value = toApiError(e)
    } finally {
      loading.value = false
    }
  }

  load()

  return { tab, loading, error, experiences, wishes, load }
}
