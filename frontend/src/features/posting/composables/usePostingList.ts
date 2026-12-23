import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter, type LocationQueryRaw } from 'vue-router'
import { toApiError } from '@/api/http'
import { listJobRoles } from '@/api/jobRoles'
import { listPostings } from '@/api/postings'
import {
  addSkill,
  chipRemovalPatch,
  clearAllChipsPatch,
  conditionChips,
  parseSkills,
  removeSkill,
  toPostingParams,
} from '@/features/posting/postingView'
import { useScrapSync } from '@/features/posting/scrapSignal'
import type { PostingFilters, SkillOption } from '@/features/posting/types/view'
import { useAuthStore } from '@/stores/auth'
import { resetAndReload } from '@/utils/resetAndReload'
import type { ApiError } from '@/types/api'
import type { JobRole } from '@/types/jobRole'
import type { Posting, PostingSortValue } from '@/types/posting'

export const POSTING_PAGE_SIZE = 10
const COMPETENCY_NAME_MAX = 30

const REQUIREMENT_KINDS = ['REQUIRED', 'PREFERRED'] as const
const one = (value: unknown): string => (typeof value === 'string' ? value : '')

/**
 * S-19 공고 검색의 상태. 공개 화면이라 비회원도 쓴다. 추천순과 "내 공백 역량"만 회원 전용이라
 * 비회원에게는 비활성으로 두고 API 를 부르지 않는다(부르면 401 로 로그인 화면에 튕긴다).
 * 검색 조건과 쪽은 모두 주소 쿼리에 둔다(?tab=&keyword=&jobRoleId=&skillId=&skillName=&requirementType=
 * &competencyId=&competencyName=&career=&gapOnly=&includeExpired=&alwaysOpen=&sort=&page=). 그래서 새로고침·뒤로 가기·링크 공유에도 같은 결과가 나온다.
 */
export function usePostingList() {
  const route = useRoute()
  const router = useRouter()
  const auth = useAuthStore()

  const isLive = computed(() => one(route.query.tab) === 'live')
  // 등록 공고 탭의 보기 방식: 목록(기본) 또는 달력(?view=calendar)
  const isCalendar = computed(() => !isLive.value && one(route.query.view) === 'calendar')

  // --- 주소에서 읽은 조건. 비회원이 못 쓰는 값은 주소에 있어도 쓰지 않는다. ---
  const filters = computed<PostingFilters>(() => {
    const q = route.query
    const skills = parseSkills(q.skillId, q.skillName)
    const skillId = skills[0]?.id ?? ''
    const competencyId = /^[1-9]\d*$/.test(one(q.competencyId)) ? one(q.competencyId) : ''
    const career = one(q.career)
    const sortText = one(q.sort)
    const sort: PostingSortValue =
      sortText === 'latest'
        ? 'latest'
        : sortText === 'recommended' && auth.isLoggedIn
          ? 'recommended'
          : 'deadline'
    return {
      keyword: one(q.keyword),
      jobRoleId: /^\d+$/.test(one(q.jobRoleId)) ? one(q.jobRoleId) : '',
      skills,
      skillId,
      skillName: skills[0]?.name ?? '',
      // 필수/우대 구분은 기술을 고른 뒤에만 적용된다.
      // 반복 키(?requirementType=REQUIRED&requirementType=PREFERRED)로 여러 개를 받는다. 모르는 값은 버린다.
      requirementType: skillId
        ? REQUIREMENT_KINDS.filter((kind) => [q.requirementType].flat().includes(kind))
        : [],
      // 공백 분석(S-22)에서 넘어오는 역량 조건. 양의 정수 문자열일 때만 받는다. 이름은 칩에 보여 줄 표시 전용이다.
      competencyId,
      competencyName: competencyId
        ? one(q.competencyName).trim().slice(0, COMPETENCY_NAME_MAX)
        : '',
      career: career === 'NEWCOMER' ? 'NEWCOMER' : career === 'EXPERIENCED' ? 'EXPERIENCED' : '',
      gapOnly: auth.isLoggedIn && one(q.gapOnly) === 'true',
      includeExpired: one(q.includeExpired) === 'true',
      alwaysOpen: one(q.alwaysOpen) === 'true',
      sort,
    }
  })
  const page = computed(() => Math.max(0, Number.parseInt(one(route.query.page), 10) || 0))

  const hasFilter = computed(() => {
    const f = filters.value
    return Boolean(
      f.keyword ||
      f.jobRoleId ||
      f.skillId ||
      f.competencyId ||
      f.career ||
      f.gapOnly ||
      f.includeExpired ||
      f.alwaysOpen,
    )
  })

  // --- 조건 바꾸기: 주소를 바꾸면 아래 watch 가 다시 불러온다 ---
  function setQuery(patch: Record<string, string | string[]>) {
    const query: LocationQueryRaw = { ...route.query, ...patch }
    if (!('page' in patch)) delete query.page
    for (const key of Object.keys(query)) {
      const value = query[key]
      if (value === '' || value === null || (Array.isArray(value) && value.length === 0))
        delete query[key]
    }
    router.push({ name: 'PostingList', query })
  }

  const resetFilters = () => router.push({ name: 'PostingList' })
  const selectTab = (live: boolean) =>
    router.push({ name: 'PostingList', query: live ? { tab: 'live' } : {} })
  // 달력 보기는 검색어만 이어받는다(조건·쪽은 목록 보기 몫).
  const selectView = (calendar: boolean) =>
    router.push({
      name: 'PostingList',
      query: calendar
        ? { view: 'calendar', ...(filters.value.keyword ? { keyword: filters.value.keyword } : {}) }
        : filters.value.keyword
          ? { keyword: filters.value.keyword }
          : {},
    })

  const keywordInput = ref(filters.value.keyword)
  watch(
    () => filters.value.keyword,
    (value) => {
      keywordInput.value = value
    },
  )

  const search = () => setQuery({ keyword: keywordInput.value.trim() })
  // 기술은 칩으로 여러 개 고른다. 주소에는 skillId·skillName 을 같은 순서의 반복 키로 둔다(?skillId=3&skillName=Java&skillId=5&skillName=SQL).
  const writeSkills = (skills: SkillOption[]) =>
    setQuery({
      skillId: skills.map((skill) => skill.id),
      skillName: skills.map((skill) => skill.name),
      requirementType: skills.length ? filters.value.requirementType : [],
    })
  const selectSkill = (skill: { id: number; name: string }) =>
    writeSkills(addSkill(filters.value.skills, { id: String(skill.id), name: skill.name }))
  const removeSkillChip = (id: string) => writeSkills(removeSkill(filters.value.skills, id))
  const clearCompetency = () => setQuery({ competencyId: '', competencyName: '' })
  // 적용한 조건 칩의 × 와 "전체 해제". 기술 칩은 같은 순서의 반복 키라 id 하나만 뺀다.
  function removeChip(key: string) {
    if (key.startsWith('skill-')) return removeSkillChip(key.slice('skill-'.length))
    const patch = chipRemovalPatch(key)
    if (patch) setQuery(patch)
  }
  const clearChips = () => setQuery(clearAllChipsPatch(conditionChips(filters.value, roles.value)))

  // 로그인하면 돌아올 수 있도록 지금 주소를 redirect 로 넘긴다.
  const loginLink = computed(() => ({ path: '/login', query: { redirect: route.fullPath } }))

  // --- 직무 선택지 ---
  const roles = ref<JobRole[]>([])
  onMounted(async () => {
    try {
      roles.value = await listJobRoles()
    } catch {
      // 직무 목록을 못 받아도 검색은 쓸 수 있다. 직무 선택칸만 비어 있다.
    }
  })

  // --- 목록 ---
  const items = ref<Posting[]>([])
  useScrapSync('posted', items)
  const totalElements = ref(0)
  const loading = ref(false)
  const loaded = ref(false)
  const error = ref<ApiError | null>(null)
  const totalPages = computed(() => Math.max(1, Math.ceil(totalElements.value / POSTING_PAGE_SIZE)))

  function goToPage(next: number) {
    if (next >= 0 && next < totalPages.value) setQuery({ page: next > 0 ? String(next) : '' })
  }

  let requestSeq = 0
  async function load() {
    const seq = ++requestSeq
    loading.value = true
    error.value = null
    const f = filters.value
    try {
      const data = await listPostings(toPostingParams(f, page.value, POSTING_PAGE_SIZE))
      if (seq !== requestSeq) return
      items.value = data.content
      totalElements.value = data.totalElements
      loaded.value = true
      // 지워서 쪽수가 줄었을 때처럼 없는 쪽을 보고 있으면 마지막 쪽으로 옮긴다.
      if (data.content.length === 0 && page.value > 0 && totalElements.value > 0) {
        router.replace({ query: { ...route.query, page: String(totalPages.value - 1) } })
      }
    } catch (e) {
      if (seq !== requestSeq) return
      const err = toApiError(e)
      if (err.status === 403) {
        router.push('/')
        return
      }
      error.value = err
    } finally {
      if (seq === requestSeq) loading.value = false
    }
  }

  // 검색창의 핏루트 표시: 검색어와 필터를 지우고 목록을 새로 받는다. 달력을 보고 있었으면 달력에 머문다.
  function resetAll(reloadCalendar?: () => unknown) {
    keywordInput.value = ''
    const query = isCalendar.value ? { view: 'calendar' } : {}
    return resetAndReload(
      // 달력은 검색어가 바뀔 때만 스스로 다시 받는다
      () => (isCalendar.value ? filters.value.keyword : [filters.value, page.value]),
      () => router.push({ name: 'PostingList', query }),
      () => (isCalendar.value ? reloadCalendar?.() : load()),
    )
  }

  // 등록 탭의 조건·쪽·로그인 여부가 바뀔 때만 다시 부른다.
  watch(
    () => (isLive.value || isCalendar.value ? null : JSON.stringify([filters.value, page.value])),
    (key) => {
      if (key !== null && route.name === 'PostingList') load()
    },
    { immediate: true },
  )

  return {
    auth,
    isLive,
    isCalendar,
    filters,
    page,
    hasFilter,
    keywordInput,
    loginLink,
    roles,
    items,
    totalElements,
    totalPages,
    loading,
    loaded,
    error,
    setQuery,
    resetFilters,
    resetAll,
    selectTab,
    selectView,
    search,
    selectSkill,
    clearCompetency,
    removeChip,
    clearChips,
    removeSkillChip,
    goToPage,
    load,
  }
}
