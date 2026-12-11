import { computed, onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'
import { toApiError } from '@/api/http'
import { listCompetencies } from '@/api/experiences'
import { listJobRoles } from '@/api/jobRoles'
import type { CompetencyOption, CompetencyTag } from '@/types/experience'
import { groupCompetencies, type RoleCompetencies } from '@/utils/competencyGroups'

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
  // 직무별 묶음 머리글용: 직무마다 이어진 역량. 불러오지 못하면 빈 채로 두고 목록은 묶지 않는다.
  const roleGroups = ref<RoleCompetencies[]>([])
  let searchSeq = 0
  let roleSeq = 0
  let groupSeq = 0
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

  // 직무 4종과 직무별 역량(기존 GET /job-roles, /competencies?jobRoleId=)을 한 번 읽어 묶음으로 쓴다.
  // 실패해도 검색·추가에는 영향이 없어서 조용히 묶지 않는 목록으로 둔다.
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
  watch(jobRoleId, fetchRoleCompetencies, { immediate: true })
  onMounted(fetchSuggestions)
  onMounted(fetchRoleGroups)
  onBeforeUnmount(() => {
    clearTimeout(searchTimer)
    searchSeq++
    roleSeq++
    groupSeq++
  })

  const availableSuggestions = computed(() =>
    suggestions.value
      .filter((c) => !selected.value.some((t) => t.competencyId === c.id))
      .sort((a, b) => Number(roleIds.value.has(b.id)) - Number(roleIds.value.has(a.id))),
  )

  // 직무별 묶음. 직무 정보가 없으면 빈 배열이고 화면은 한 줄 목록으로 보여 준다.
  const groups = computed(() =>
    groupCompetencies(availableSuggestions.value, roleGroups.value, jobRoleId()),
  )

  return {
    search,
    searching,
    searchError,
    roleError,
    roleIds,
    availableSuggestions,
    groups,
    fetchSuggestions,
    fetchRoleCompetencies,
  }
}
