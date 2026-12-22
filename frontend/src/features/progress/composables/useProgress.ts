import { computed, ref, watch } from 'vue'
import { toApiError } from '@/api/http'
import { listCheckins } from '@/api/checkins'
import { listExperiences } from '@/api/experiences'
import type { ApiError } from '@/types/api'
import type { Experience } from '@/types/experience'
import { buildActivityPoints, buildPreferencePoints, plotPoints, yMaxOf } from '../points'
import { useQueryState } from '@/composables/useQueryState'
import { parseOneOf } from '@/utils/queryState'
import type { ProgressTab } from '../types/progress'

// 백엔드 ExperienceService 가 size 1~50 만 받는다(100 을 보내면 400 INVALID_PAGE). 쪽당 50, 최대 10쪽(500건)까지 읽는다.
const PAGE_SIZE = 50
const MAX_PAGES = 10

/**
 * WF28 진행 기록. 경험 기록(GET /experiences)으로 "활동 기록", 체크아웃(GET /checkins)으로 "작업 선호"를 만든다.
 * 점을 누르면 그 날짜가 선택되고 오른쪽에 그 날의 기록이 나온다. 새 API 는 없다.
 */
export function useProgress() {
  // 탭은 주소의 ?tab= 에 둔다(새로고침·뒤로 가기 때 같은 탭). 기본 탭(활동 기록)이면 주소에서 지운다.
  const tab = useQueryState<ProgressTab>('tab', {
    fallback: 'activity',
    parse: (raw) => parseOneOf<ProgressTab>(raw, ['activity', 'preference'], 'activity'),
    serialize: String,
  })
  const experiences = ref<Experience[]>([])
  const checkins = ref<Awaited<ReturnType<typeof listCheckins>>>([])
  const loading = ref(false)
  const error = ref<ApiError | null>(null)
  const selectedDate = ref('')

  async function load() {
    loading.value = true
    error.value = null
    try {
      const rows: Experience[] = []
      for (let page = 0; page < MAX_PAGES; page++) {
        const data = await listExperiences({ page, size: PAGE_SIZE })
        rows.push(...data.content)
        if (data.content.length < PAGE_SIZE) break
      }
      experiences.value = rows
      checkins.value = await listCheckins()
    } catch (e) {
      error.value = toApiError(e)
    } finally {
      loading.value = false
    }
  }

  const points = computed(() =>
    tab.value === 'activity'
      ? buildActivityPoints(experiences.value.map((e) => e.doneDate))
      : buildPreferencePoints(checkins.value),
  )
  const yMax = computed(() => yMaxOf(points.value))
  const plotted = computed(() => plotPoints(points.value, yMax.value))
  const selected = computed(
    () => plotted.value.find((p) => p.date === selectedDate.value) ?? plotted.value.at(-1) ?? null,
  )
  // 선택한 날짜에 남긴 경험 기록(작업 선호 탭은 그 날 체크아웃이 달린 경험)
  const dayExperiences = computed(() => {
    const date = selected.value?.date
    if (!date) return []
    if (tab.value === 'activity') return experiences.value.filter((e) => e.doneDate === date)
    const ids = new Set(
      checkins.value.filter((c) => c.doneDate === date).map((c) => c.experienceId),
    )
    return experiences.value.filter((e) => ids.has(e.id))
  })

  // 탭을 바꾸거나 새로 불러오면 가장 최근 점을 고른다(12/22 QA: 지금까지 쌓인 건수가 먼저 보이게).
  watch([tab, points], () => {
    selectedDate.value = points.value.at(-1)?.date ?? ''
  })

  load()

  return { tab, loading, error, plotted, yMax, selected, dayExperiences, selectedDate, load }
}
