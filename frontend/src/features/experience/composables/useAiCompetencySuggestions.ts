import { computed, ref } from 'vue'
import { listCompetencies } from '@/api/experiences'
import { toApiError } from '@/api/http'
import type { CompetencyOption } from '@/types/experience'
import type { AiSuggestion } from '../types/ai'

const SUGGESTION_COUNT = 3

/**
 * S-07 "AI 역량 추천 받기". 백엔드 필요: ai_job 타입 SKILL_TAG API 가 아직 없어서(Figma 컴포넌트 설명 "API 아직 없음"),
 * 지금은 역량 목록(GET /competencies)에서 "한 일" 글에 이름이 나오는 역량을 먼저, 모자라면 나머지 앞쪽을 3개 골라 보여 준다.
 * API 가 생기면 request() 안의 고르는 부분만 바꾼다. 확정한 역량은 일반 태그와 같은 목록에 들어가고(부모가 추가),
 * 어떤 태그가 AI 추천에서 왔는지는 confirmedIds 로 안다. 제외한 역량은 다시 추천하지 않고 "되돌리기"로 되살린다.
 */
export function useAiCompetencySuggestions(
  task: () => string,
  isSelected: (id: number) => boolean,
) {
  const items = ref<AiSuggestion[]>([])
  const loading = ref(false)
  const error = ref('')
  const requested = ref(false)

  const confirmedIds = computed(
    () => new Set(items.value.filter((i) => i.state === 'confirmed').map((i) => i.competency.id)),
  )
  const confirmedCount = computed(() => confirmedIds.value.size)
  const excludedCount = computed(() => items.value.filter((i) => i.state === 'excluded').length)

  function pick(all: CompetencyOption[]): CompetencyOption[] {
    const text = task().toLowerCase()
    const free = all.filter((c) => !isSelected(c.id))
    const matched = free.filter((c) => text.includes(c.name.toLowerCase()))
    const rest = free.filter((c) => !matched.includes(c))
    return [...matched, ...rest].slice(0, SUGGESTION_COUNT)
  }

  async function request() {
    if (loading.value) return
    loading.value = true
    error.value = ''
    try {
      const picked = pick(await listCompetencies({}))
      items.value = picked.map((competency) => ({ competency, state: 'suggested' }))
      requested.value = true
    } catch (e) {
      error.value = toApiError(e).message
    } finally {
      loading.value = false
    }
  }

  function setState(item: AiSuggestion, state: AiSuggestion['state']) {
    item.state = state
  }

  /** 태그에서 빼면 추천 칩도 확정에서 풀어, 다시 고를 수 있게 한다. */
  function release(competencyId: number) {
    const item = items.value.find((i) => i.competency.id === competencyId)
    if (item && item.state === 'confirmed') item.state = 'suggested'
  }

  return {
    items,
    loading,
    error,
    requested,
    confirmedIds,
    confirmedCount,
    excludedCount,
    request,
    setState,
    release,
  }
}
