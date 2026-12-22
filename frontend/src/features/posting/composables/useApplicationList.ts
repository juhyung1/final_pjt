import { computed, onMounted, reactive, ref, toRefs, watch } from 'vue'
import { toApiError } from '@/api/http'
import { useQueryState } from '@/composables/useQueryState'
import { parseOneOf, parsePage } from '@/utils/queryState'
import {
  APPLICATION_PAGE_SIZE,
  APPLICATION_STATUS_FILTERS,
  emptyApplicationListState,
  goApplicationPage,
  listMyApplications,
  runLoadApplicationList,
  selectApplicationStatus,
} from '@/api/applications'
import type { ApplicationListQuery } from '@/types/application'

// 지원 현황 탭은 실시간 공공기관 공고의 지원 상태까지 함께 보여 준다(일정의 공고 선택지는 등록 공고만 쓴다).
const listWithLive = (query: ApplicationListQuery) =>
  listMyApplications({ ...query, includeLive: true })

/**
 * S-21 "지원 현황" 탭의 상태. 상태별 거르기·쪽 이동·번호표(늦게 온 옛 응답 버리기)는 api/applicationFlows.ts 의 규칙을 그대로 쓴다.
 */
export function useApplicationList() {
  const state = reactive(emptyApplicationListState())
  const { loading, error, items, total, page, status } = toRefs(state)

  // 상태·쪽은 주소(?status=, ?appPage=)와 이어 둔다. 처음에는 주소 값으로 시작하고, 바뀌면 주소에 반영하며, 뒤로 가기로 주소가 바뀌면 따라간다.
  const statusValues = APPLICATION_STATUS_FILTERS.map((f) => f.value)
  const urlStatus = useQueryState('status', {
    fallback: '',
    parse: (raw) => parseOneOf(raw, statusValues, ''),
    serialize: String,
    resetKeys: ['appPage'],
  })
  const urlPage = useQueryState('appPage', { fallback: 0, parse: parsePage, serialize: String })
  state.status = urlStatus.value
  state.page = urlPage.value
  watch([() => state.status, () => state.page], ([nextStatus, nextPage]) => {
    urlStatus.value = nextStatus
    urlPage.value = nextPage
  })
  watch([urlStatus, urlPage], ([nextStatus, nextPage]) => {
    if (nextStatus === state.status && nextPage === state.page) return
    state.status = nextStatus
    state.page = nextPage
    load()
  })

  // 상태별 건수("전체 12 · 지원 예정 3 …"). 건수 API 가 없어 상태마다 1쪽을 불러 totalElements 만 읽는다(백엔드 추가 필요).
  const counts = ref<Record<string, number>>({})
  async function loadCounts() {
    try {
      const pages = await Promise.all(
        APPLICATION_STATUS_FILTERS.map((f) => listWithLive({ status: f.value, page: 0 })),
      )
      counts.value = Object.fromEntries(
        APPLICATION_STATUS_FILTERS.map((f, i) => [f.value, pages[i].totalElements]),
      )
    } catch {
      // 건수를 못 받아도 목록은 쓸 수 있다. 탭에 건수만 빠진다.
    }
  }

  const load = () => runLoadApplicationList(state, listWithLive, toApiError)
  onMounted(() => {
    load()
    loadCounts()
  })

  function selectStatus(value: string) {
    if (selectApplicationStatus(state, value)) load()
  }

  function goToPage(next: number) {
    if (goApplicationPage(state, next)) load()
  }

  const totalPages = computed(() => Math.max(1, Math.ceil(total.value / APPLICATION_PAGE_SIZE)))

  return {
    loading,
    error,
    items,
    total,
    page,
    status,
    totalPages,
    counts,
    load,
    selectStatus,
    goToPage,
  }
}
