import { computed, onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'
import { toApiError } from '@/api/http'
import { listCompetencies } from '@/api/experiences'
import { listJobRoles } from '@/api/jobRoles'
import type { CompetencyOption, CompetencyTag } from '@/types/experience'
import { groupCompetencies, type RoleCompetencies } from '@/utils/competencyGroups'

/** 역량 검색과 직무 탭. 이전 요청의 늦은 응답은 버린다. */
export function useCompetencySearch(selected: Ref<CompetencyTag[]>) {
  const search = ref('')
  const suggestions = ref<CompetencyOption[]>([])
  const resultKeyword = ref('') // 지금 suggestions 를 찾은 검색어. 비어 있으면 전체 목록이다
  const searching = ref(false)
  const searchError = ref('')
  // 직무 탭용: 직무마다 이어진 역량. 불러오지 못하면 빈 채로 두고 목록은 묶지 않는다.
  const roleGroups = ref<RoleCompetencies[]>([])
  let searchSeq = 0
  let groupSeq = 0
  let searchTimer: ReturnType<typeof setTimeout> | undefined

  async function fetchSuggestions() {
    const seq = ++searchSeq
    const keyword = search.value.trim()
    searching.value = true
    try {
      const rows = await listCompetencies({ keyword })
      if (seq !== searchSeq) return
      resultKeyword.value = keyword
      suggestions.value = rows
      searchError.value = ''
    } catch (e) {
      if (seq !== searchSeq) return
      searchError.value = toApiError(e).message
    } finally {
      if (seq === searchSeq) searching.value = false
    }
  }

  // 직무 4종과 직무별 역량(기존 GET /job-roles, /competencies?jobRoleId=)을 한 번 읽어 탭으로 쓴다.
  // 실패해도 검색·추가에는 영향이 없어서 조용히 탭 없는 목록으로 둔다.
  async function fetchRoleGroups() {
    const seq = ++groupSeq
    try {
      const roles = await listJobRoles()
      const rows = await Promise.all(
        roles.map(async (role) => ({
          id: role.id,
          name: role.name,
          competencyIds: new Set((await listCompetencies({ jobRoleId: role.id })).map((c) => c.id)),
        })),
      )
      if (seq === groupSeq) roleGroups.value = rows
    } catch {
      if (seq === groupSeq) roleGroups.value = []
    }
  }

  watch(search, () => {
    clearTimeout(searchTimer)
    // 이전 검색이 debounce 중에 돌아와 결과를 덮지 않도록 즉시 무효화한다.
    searchSeq++
    searchTimer = setTimeout(fetchSuggestions, 250)
  })
  onMounted(fetchSuggestions)
  onMounted(fetchRoleGroups)
  onBeforeUnmount(() => {
    clearTimeout(searchTimer)
    searchSeq++
    groupSeq++
  })

  const availableSuggestions = computed(() =>
    suggestions.value.filter((c) => !selected.value.some((t) => t.competencyId === c.id)),
  )

  // 직무 탭. 직무 정보가 없으면 빈 배열이고 화면은 탭 없이 보여 준다.
  const groups = computed(() => groupCompetencies(availableSuggestions.value, roleGroups.value))
  const isSearchResult = computed(() => resultKeyword.value !== '')
  /** Enter 로 넣을 첫 결과. 아직 옛 검색어의 결과가 보이는 중이면 없다(엉뚱한 역량이 들어가지 않게). */
  const firstMatch = computed(() =>
    isSearchResult.value && resultKeyword.value === search.value.trim()
      ? availableSuggestions.value[0]
      : undefined,
  )

  return {
    search,
    searching,
    searchError,
    availableSuggestions,
    groups,
    isSearchResult,
    firstMatch,
    fetchSuggestions,
  }
}
