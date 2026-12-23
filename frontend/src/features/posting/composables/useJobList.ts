import { computed, ref, watch } from 'vue'
import { useRoute, useRouter, type LocationQueryRaw } from 'vue-router'
import { toApiError } from '@/api/http'
import { listJobRoles } from '@/api/jobRoles'
import { resetAndReload } from '@/utils/resetAndReload'
import type { ApiError } from '@/types/api'
import type { JobRole } from '@/types/jobRole'

/**
 * S-17 직무 비교 화면의 직무 카드 상태. 공개 화면이라 회원 전용 API 는 부르지 않는다.
 * 검색어는 주소의 쿼리(?keyword=)에 둔다. 그래서 새로고침이나 뒤로 가기를 해도 보던 결과로 돌아온다.
 */
export function useJobList() {
  const route = useRoute()
  const router = useRouter()

  const keywordInput = ref('')
  const items = ref<JobRole[]>([])
  // 비교에서 고를 직무. 검색으로 카드가 줄어도 네 직무를 모두 고를 수 있게 따로 둔다
  const allRoles = ref<JobRole[]>([])
  const loading = ref(false)
  const loaded = ref(false)
  const error = ref<ApiError | null>(null)

  // 지금 적용된 검색어(입력칸이 아니라 주소 기준)
  const keyword = computed(() =>
    typeof route.query.keyword === 'string' ? route.query.keyword : '',
  )

  // 검색어만 바꾸고 나머지 쿼리는 둔다.
  function pushKeyword(next: string) {
    const query: LocationQueryRaw = { ...route.query, keyword: next }
    if (next === '') delete query.keyword
    return router.push({ name: 'JobList', query })
  }

  function search() {
    pushKeyword(keywordInput.value.trim())
  }

  function resetSearch() {
    return pushKeyword('')
  }

  let requestSeq = 0
  async function load() {
    const seq = ++requestSeq
    loading.value = true
    error.value = null
    try {
      const rows = await listJobRoles({ keyword: keyword.value.trim() })
      if (seq !== requestSeq) return
      items.value = rows
      if (!keyword.value.trim()) allRoles.value = rows
      else if (!allRoles.value.length) allRoles.value = await listJobRoles({})
      loaded.value = true
    } catch (e) {
      if (seq !== requestSeq) return
      // 이전 검색어의 결과가 오류와 함께 남아 새 검색 결과처럼 보이지 않게 지운다.
      items.value = []
      error.value = toApiError(e)
    } finally {
      if (seq === requestSeq) loading.value = false
    }
  }

  watch(
    keyword,
    (value) => {
      if (route.name !== 'JobList') return
      keywordInput.value = value
      load()
    },
    { immediate: true },
  )

  // 검색창의 핏루트 표시: 검색어를 지우고 목록을 새로 받는다
  function resetAll() {
    keywordInput.value = ''
    return resetAndReload(() => keyword.value, resetSearch, load)
  }

  return {
    keyword,
    keywordInput,
    items,
    allRoles,
    loading,
    loaded,
    error,
    search,
    resetSearch,
    resetAll,
    load,
  }
}
