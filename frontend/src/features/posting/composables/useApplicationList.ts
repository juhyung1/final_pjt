import { computed, onMounted, reactive, toRefs } from 'vue'
import { toApiError } from '@/api/http'
import {
  APPLICATION_PAGE_SIZE,
  emptyApplicationListState,
  goApplicationPage,
  listMyApplications,
  runLoadApplicationList,
  selectApplicationStatus,
} from '@/api/applications'

/**
 * S-21 "지원 현황" 탭의 상태. 상태별 거르기·쪽 이동·번호표(늦게 온 옛 응답 버리기)는 api/applicationFlows.ts 의 규칙을 그대로 쓴다.
 */
export function useApplicationList() {
  const state = reactive(emptyApplicationListState())
  const { loading, error, items, total, page, status } = toRefs(state)

  const load = () => runLoadApplicationList(state, listMyApplications, toApiError)
  onMounted(load)

  function selectStatus(value: string) {
    if (selectApplicationStatus(state, value)) load()
  }

  function goToPage(next: number) {
    if (goApplicationPage(state, next)) load()
  }

  const totalPages = computed(() => Math.max(1, Math.ceil(total.value / APPLICATION_PAGE_SIZE)))

  return { loading, error, items, total, page, status, totalPages, load, selectStatus, goToPage }
}
