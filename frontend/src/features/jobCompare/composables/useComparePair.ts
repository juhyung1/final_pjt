import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { JobRole } from '@/types/jobRole'
import { compareQuery, normalizePair, parseCompareQuery } from '../jobCompareRules'

/**
 * 비교할 직무 두 개. 주소 `?a=&b=` 가 기준이라 새로고침·공유해도 같은 쌍이 열린다.
 * 주소에 없거나 올바르지 않으면 목록의 앞 두 직무를 보인다(주소는 고를 때만 바꾼다).
 */
export function useComparePair(getRoles: () => JobRole[]) {
  const route = useRoute()
  const router = useRouter()

  const pair = computed(() => {
    const parsed = parseCompareQuery(route.query)
    const ids = getRoles().map((role) => role.id)
    if (parsed.ok && ids.includes(parsed.pair.a) && ids.includes(parsed.pair.b)) return parsed.pair
    return ids.length >= 2 ? normalizePair(ids[0], ids[1]) : null
  })

  function pick(side: 'a' | 'b', id: number) {
    const now = pair.value
    if (!now) return
    const next = normalizePair(side === 'a' ? id : now.a, side === 'b' ? id : now.b)
    if (!next) return
    const { ai: _ai, ...rest } = route.query
    router.replace({ name: 'JobList', query: { ...rest, ...compareQuery(next) } })
  }

  return { pair, pick }
}
