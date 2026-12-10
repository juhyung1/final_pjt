import { computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { normalizeJobCompare } from '@/api/jobCompare'
import { useAiJob } from '@/composables/useAiJob'
import { useAuthStore } from '@/stores/auth'
import type { RawJobCompare } from '@/types/jobCompare'
import {
  compareQuery,
  compareRequestKey,
  comparePayload,
  isCanonicalQuery,
  parseCompareQuery,
  queryProblemMessage,
  requestProblem,
} from '../jobCompareRules'

/**
 * S-39 직무 비교 화면의 상태. 주소 `?a=&b=` 의 직무 쌍을 읽고, 회원이면 들어오자마자 요청한다(POST /ai-jobs feature=JOB_COMPARE).
 * - 처음 요청 키는 직무 쌍이 같으면 늘 같다(job-compare-{작은 id}-{큰 id}). 같은 쌍으로 다시 들어오면 서버가 첫 작업을 돌려줘서 한도를 다시 쓰지 않는다.
 * - "다시 받기"는 새 키로 보낸다. 새 작업이 생겨 오늘 AI 한도를 1회 쓴다.
 * - 비회원은 요청하지 않는다(서버도 회원 전용). 화면이 로그인 안내를 보인다.
 * - 주소가 올바르지 않으면(없음·같은 직무·숫자 아님) 요청하지 않고 안내 문구만 둔다.
 */
export function useJobCompare() {
  const route = useRoute()
  const router = useRouter()
  const auth = useAuthStore()
  const ai = useAiJob<RawJobCompare>()

  const parsed = computed(() => parseCompareQuery(route.query))
  const pair = computed(() => (parsed.value.ok ? parsed.value.pair : null))
  const queryMessage = computed(() =>
    parsed.value.ok ? '' : queryProblemMessage(parsed.value.reason),
  )

  const compare = computed(() =>
    ai.status.value === 'succeeded' ? normalizeJobCompare(ai.result.value) : null,
  )
  // 성공했는데 결과를 읽지 못한 경우(직무 두 개가 빠진 응답)
  const unreadable = computed(() => ai.status.value === 'succeeded' && compare.value === null)
  const isBusy = computed(() => ['pending', 'running'].includes(ai.status.value))
  const problem = computed(() => requestProblem(ai.error.value))
  const loginTarget = computed(() => ({ path: '/login', query: { redirect: route.fullPath } }))

  function request(fresh = false) {
    if (!pair.value || !auth.isLoggedIn) return
    ai.start('JOB_COMPARE', comparePayload(pair.value), {
      idempotencyKey: compareRequestKey(pair.value, fresh, Date.now()),
    })
  }

  // 직무 쌍이 바뀌면(주소가 바뀌면) 이전 요청은 버리고 새 쌍으로 요청한다. 로그인 상태가 바뀌어도 다시 본다.
  // 값이 같은 새 배열이 와도 다시 요청하지 않게 문자열 하나로 비교한다(주소를 정렬해 바꿀 때 두 번 요청하지 않는다).
  watch(
    () => `${pair.value?.a ?? ''}-${pair.value?.b ?? ''}-${auth.isLoggedIn}`,
    () => {
      ai.discard()
      request()
    },
    { immediate: true },
  )

  // 거꾸로 적은 주소(?a=5&b=3)는 정렬한 주소로 바꿔 둔다(뒤로 가기에 같은 화면이 쌓이지 않게 replace).
  watch(
    pair,
    (value) => {
      if (value && !isCanonicalQuery(route.query, value)) {
        router.replace({ name: 'JobCompare', query: compareQuery(value) })
      }
    },
    { immediate: true },
  )

  return {
    auth,
    ai,
    pair,
    queryMessage,
    compare,
    unreadable,
    isBusy,
    problem,
    loginTarget,
    request,
  }
}
