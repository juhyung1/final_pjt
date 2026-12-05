import { computed, onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'
import { toApiError } from '@/api/http'
import { listCompetencies } from '@/api/experiences'
import type { CompetencyOption, CompetencyTag } from '@/types/experience'

/**
 * 역량 태그 검색. 입력이 멈춘 뒤 250ms 에 GET /competencies?keyword= 를 부르고,
 * 늦게 온 이전 응답은 버린다. selected 에 이미 있는 역량은 추천에서 뺀다.
 */
export function useCompetencySearch(selected: Ref<CompetencyTag[]>) {
  const search = ref('')
  const suggestions = ref<CompetencyOption[]>([])
  const searching = ref(false)
  const searchError = ref('')

  let searchSeq = 0
  let searchTimer: ReturnType<typeof setTimeout> | undefined

  async function fetchSuggestions() {
    const seq = ++searchSeq
    searching.value = true
    try {
      const rows = await listCompetencies({ keyword: search.value.trim() })
      if (seq !== searchSeq) return
      suggestions.value = rows
      searchError.value = ''
    } catch (e) {
      if (seq !== searchSeq) return
      searchError.value = toApiError(e).message
    } finally {
      if (seq === searchSeq) searching.value = false
    }
  }

  watch(search, () => {
    clearTimeout(searchTimer)
    searchTimer = setTimeout(fetchSuggestions, 250)
  })
  onMounted(fetchSuggestions)
  onBeforeUnmount(() => clearTimeout(searchTimer))

  const availableSuggestions = computed(() =>
    suggestions.value.filter((c) => !selected.value.some((t) => t.competencyId === c.id)),
  )

  return { search, suggestions, searching, searchError, availableSuggestions, fetchSuggestions }
}
