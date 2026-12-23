import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter, type LocationQueryRaw } from 'vue-router'
import { toApiError } from '@/api/http'
import { listJobRoles } from '@/api/jobRoles'
import { DEFAULT_BOARD, KEYWORD_MAX, isBoardType, listPosts } from '@/api/posts'
import { DEFAULT_POST_SORT, postSortQuery, toPostSort } from '@/features/community/postSort'
import { DEFAULT_SEARCH_IN, searchInQuery, toSearchIn } from '@/features/community/postSearchScope'
import { NO_ROLE_QUERY, roleFilterParams } from '@/utils/postRole'
import { resetAndReload } from '@/utils/resetAndReload'
import type { ApiError } from '@/types/api'
import type { JobRole } from '@/types/jobRole'
import type { PostItem, PostSortValue } from '@/types/community'

// 12/22 사용자 결정: 게시글 목록은 한 쪽에 10개씩. 쪽 번호는 BasePager 기본값대로 5개씩 묶는다.
export const POST_PAGE_SIZE = 10

const one = (value: unknown): string => {
  const first = Array.isArray(value) ? value[0] : value
  return typeof first === 'string' ? first : ''
}

/**
 * S-23 게시판 목록의 상태. 조건은 모두 주소 쿼리(board·jobRoleId·keyword·searchIn·sort·page)에 둬서
 * 새로고침·뒤로 가기·링크 공유에도 같은 목록이 나온다(공고 검색 S-19 와 같은 방식).
 * 쿼리 board 는 API 의 boardType 값을 그대로 쓴다(REVIEW·MENTOR_QA·FREE·TEAM_RECRUIT).
 */
export function usePostList() {
  const route = useRoute()
  const router = useRouter()

  const filters = computed(() => {
    const q = route.query
    const board = one(q.board)
    const jobRoleId = one(q.jobRoleId)
    return {
      board: isBoardType(board) ? board : DEFAULT_BOARD,
      jobRoleId: /^\d+$/.test(jobRoleId) || jobRoleId === NO_ROLE_QUERY ? jobRoleId : '',
      keyword: one(q.keyword).slice(0, KEYWORD_MAX),
      searchIn: toSearchIn(one(q.searchIn)),
    }
  })
  // 정렬은 조건이 아니라서 filters 밖에 둔다("조건 지우기"·hasFilter 와 무관).
  const sort = computed(() => toPostSort(one(route.query.sort)))
  const page = computed(() => Math.max(0, Number.parseInt(one(route.query.page), 10) || 0))

  function setQuery(patch: Record<string, string>) {
    const query: LocationQueryRaw = { ...route.query, ...patch }
    if (!('page' in patch)) delete query.page
    for (const key of Object.keys(query)) {
      if (query[key] === '' || query[key] === null) delete query[key]
    }
    return router.push({ name: 'CommunityList', query })
  }

  // 탭을 바꾸면 검색어·직무는 그대로 두고 첫 쪽부터 본다.
  const selectBoard = (board: string) => setQuery({ board })
  const selectSort = (value: PostSortValue) => setQuery({ sort: postSortQuery(value) })

  // 검색 범위를 바꾸면 이미 찾은 검색어는 새 범위로 바로 다시 찾는다.
  const selectSearchIn = (value: string) => setQuery({ searchIn: searchInQuery(value) })

  const keywordInput = ref(filters.value.keyword)
  watch(
    () => filters.value.keyword,
    (value) => {
      keywordInput.value = value
    },
  )
  const search = () => setQuery({ keyword: keywordInput.value.trim() })

  // 글쓰기: 지금 탭을 미리 고른 채로 연다. 비회원은 로그인 후 돌아온다.
  const writeLink = computed(() => ({ name: 'PostNew', query: { board: filters.value.board } }))
  const loginLink = computed(() => ({
    path: '/login',
    query: { redirect: router.resolve(writeLink.value).fullPath },
  }))

  const roles = ref<JobRole[]>([])
  onMounted(async () => {
    try {
      roles.value = await listJobRoles()
    } catch {
      // 직무 목록을 못 받아도 글 목록은 본다. 직무 선택칸만 비어 있다.
    }
  })

  const items = ref<PostItem[]>([])
  const totalElements = ref(0)
  const loading = ref(false)
  const loaded = ref(false)
  const error = ref<ApiError | null>(null)
  const totalPages = computed(() => Math.max(1, Math.ceil(totalElements.value / POST_PAGE_SIZE)))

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
      const data = await listPosts({
        boardType: f.board,
        ...roleFilterParams(f.jobRoleId),
        keyword: f.keyword,
        searchIn: f.keyword && f.searchIn !== DEFAULT_SEARCH_IN ? f.searchIn : undefined,
        sort: sort.value === DEFAULT_POST_SORT ? undefined : sort.value,
        page: page.value,
        size: POST_PAGE_SIZE,
      })
      if (seq !== requestSeq) return
      items.value = data.content
      totalElements.value = data.totalElements ?? 0
      loaded.value = true
      // 글이 지워져 쪽수가 줄었을 때처럼 없는 쪽이면 마지막 쪽으로 옮긴다.
      if (data.content.length === 0 && page.value > 0 && totalElements.value > 0) {
        router.replace({ query: { ...route.query, page: String(totalPages.value - 1) } })
      }
    } catch (e) {
      if (seq !== requestSeq) return
      error.value = toApiError(e)
    } finally {
      if (seq === requestSeq) loading.value = false
    }
  }

  watch(
    () =>
      route.name === 'CommunityList'
        ? JSON.stringify([filters.value, sort.value, page.value])
        : null,
    (key) => {
      if (key !== null) load()
    },
    { immediate: true },
  )

  // 검색창의 핏루트 표시: 검색어·직무·검색 범위를 지우고 목록을 새로 받는다(게시판과 정렬은 그대로)
  function resetAll() {
    keywordInput.value = ''
    return resetAndReload(
      () => [filters.value, page.value],
      () => setQuery({ jobRoleId: '', keyword: '', searchIn: '' }),
      load,
    )
  }

  // 필터 창의 "필터 초기화": 창 안의 값(직무·검색 범위)만 처음으로 되돌리고 검색어는 둔다
  const resetPanel = () => setQuery({ jobRoleId: '', searchIn: '' })
  // 깔때기 버튼에 붙는 수: 필터 창에서 처음 값과 다르게 고른 칸 수
  const filterCount = computed(
    () =>
      Number(filters.value.jobRoleId !== '') + Number(filters.value.searchIn !== DEFAULT_SEARCH_IN),
  )
  const hasFilter = computed(() => Boolean(filters.value.jobRoleId || filters.value.keyword))

  return {
    filters,
    sort,
    page,
    hasFilter,
    filterCount,
    resetPanel,
    keywordInput,
    writeLink,
    loginLink,
    roles,
    items,
    totalElements,
    totalPages,
    loading,
    loaded,
    error,
    setQuery,
    selectBoard,
    selectSort,
    selectSearchIn,
    search,
    resetAll,
    goToPage,
    load,
  }
}
