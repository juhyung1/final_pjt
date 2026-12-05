import { computed } from 'vue'
import { useRoute, useRouter, type LocationQueryValue } from 'vue-router'

export type AnalysisViewMode = 'chart' | 'table'

const one = (value: LocationQueryValue | LocationQueryValue[] | undefined): string =>
  typeof value === 'string' ? value : ''

/**
 * S-10 의 보기(?view=table)와 열린 근거 패널(?role=직무id)을 주소의 쿼리에 둔다.
 * 그래서 새로고침이나 S-08 에서 뒤로 돌아와도 보던 화면이 그대로 나온다.
 * 값을 바꿀 때는 router.replace 라서 뒤로 가기 기록이 쌓이지 않는다.
 */
export function useAnalysisQuery() {
  const route = useRoute()
  const router = useRouter()

  const view = computed<AnalysisViewMode>(() =>
    one(route.query.view) === 'table' ? 'table' : 'chart',
  )
  const selectedId = computed(() => {
    const raw = one(route.query.role)
    return /^\d+$/.test(raw) ? Number(raw) : null
  })

  function setQuery(patch: Record<string, string | null>) {
    const query: Record<string, LocationQueryValue | LocationQueryValue[] | undefined> = {
      ...route.query,
      ...patch,
    }
    for (const key of Object.keys(query)) {
      if (query[key] === null || query[key] === '') delete query[key]
    }
    router.replace({ name: 'Analysis', query })
  }

  return {
    view,
    selectedId,
    setView: (next: AnalysisViewMode) => setQuery({ view: next === 'table' ? 'table' : null }),
    selectRole: (jobRoleId: number) => setQuery({ role: String(jobRoleId) }),
    closePanel: () => setQuery({ role: null }),
  }
}
