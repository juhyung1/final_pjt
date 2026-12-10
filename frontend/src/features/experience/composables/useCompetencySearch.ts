import { computed, onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'
import { toApiError } from '@/api/http'
import { listCompetencies } from '@/api/experiences'
import type { CompetencyOption, CompetencyTag } from '@/types/experience'

/** 전체 검색 결과에서 선택한 직무의 역량을 앞에 둔다. 이전 요청의 늦은 응답은 버린다. */
export function useCompetencySearch(
  selected: Ref<CompetencyTag[]>,
  jobRoleId: () => number | string | null | undefined = () => null,
) {
  const search = ref('')
  const suggestions = ref<CompetencyOption[]>([])
  const roleIds = ref<Set<number>>(new Set())
  const searching = ref(false)
  const searchError = ref('')
  const roleError = ref(false)
  let searchSeq = 0
  let roleSeq = 0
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

  async function fetchRoleCompetencies() {
    const seq = ++roleSeq
    const id = jobRoleId()
    roleIds.value = new Set()
    roleError.value = false
    if (!id) return
    try {
      const rows = await listCompetencies({ jobRoleId: id })
      if (seq === roleSeq) roleIds.value = new Set(rows.map((item) => item.id))
    } catch {
      if (seq === roleSeq) roleError.value = true
    }
  }

  watch(search, () => {
    clearTimeout(searchTimer)
    // 이전 검색이 debounce 중에 돌아와 결과를 덮지 않도록 즉시 무효화한다.
    searchSeq++
    searchTimer = setTimeout(fetchSuggestions, 250)
  })
  watch(jobRoleId, fetchRoleCompetencies, { immediate: true })
  onMounted(fetchSuggestions)
  onBeforeUnmount(() => {
    clearTimeout(searchTimer)
    searchSeq++
    roleSeq++
  })

  const availableSuggestions = computed(() =>
    suggestions.value
      .filter((c) => !selected.value.some((t) => t.competencyId === c.id))
      .sort((a, b) => Number(roleIds.value.has(b.id)) - Number(roleIds.value.has(a.id))),
  )

  return {
    search,
    searching,
    searchError,
    roleError,
    roleIds,
    availableSuggestions,
    fetchSuggestions,
    fetchRoleCompetencies,
  }
}
