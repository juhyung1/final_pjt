import { computed, watch } from 'vue'
import { useRoute } from 'vue-router'
import { normalizeJobCompare } from '@/api/jobCompare'
import { useAiJob } from '@/composables/useAiJob'
import { useAuthStore } from '@/stores/auth'
import type { RawJobCompare } from '@/types/jobCompare'
import { comparePayload, compareRequestKey, requestProblem, type JobPair } from '../jobCompareRules'

/**
 * 직무 비교의 AI 정리. "AI로 차이 정리하기"를 눌러야 요청한다(POST /ai-jobs feature=JOB_COMPARE, 12/23).
 * 알림·예전 주소(/jobs/compare)로 들어온 경우(?ai=1)만 바로 요청한다. 같은 쌍이면 첫 작업 결과가 그대로 온다.
 * - 처음 요청 키는 직무 쌍이 같으면 늘 같다(job-compare-{작은 id}-{큰 id}). 같은 쌍으로 다시 들어오면 서버가 첫 작업을 돌려줘서 한도를 다시 쓰지 않는다.
 * - "다시 받기"는 새 키로 보낸다. 새 작업이 생겨 오늘 AI 한도를 1회 쓴다.
 * - 비회원은 요청하지 않는다(서버도 회원 전용). 화면이 로그인 안내를 보인다.
 */
export function useJobCompare(getPair: () => JobPair) {
  const route = useRoute()
  const auth = useAuthStore()
  const ai = useAiJob<RawJobCompare>()

  const compare = computed(() =>
    ai.status.value === 'succeeded' ? normalizeJobCompare(ai.result.value) : null,
  )
  // 성공했는데 결과를 읽지 못한 경우(직무 두 개가 빠진 응답)
  const unreadable = computed(() => ai.status.value === 'succeeded' && compare.value === null)
  const isBusy = computed(() => ['pending', 'running'].includes(ai.status.value))
  const problem = computed(() => requestProblem(ai.error.value))
  const loginTarget = computed(() => ({ path: '/login', query: { redirect: route.fullPath } }))

  function request(fresh = false) {
    if (!auth.isLoggedIn) return
    ai.start('JOB_COMPARE', comparePayload(getPair()), {
      idempotencyKey: compareRequestKey(getPair(), fresh, Date.now()),
    })
  }

  // 직무 쌍이 바뀌면 이전 요청은 버린다. 값이 같은 새 객체가 와도 다시 돌지 않게 문자열 하나로 비교한다.
  watch(
    () => `${getPair().a}-${getPair().b}-${auth.isLoggedIn}`,
    () => {
      ai.discard()
      if (route.query.ai === '1') request()
    },
    { immediate: true },
  )

  return {
    auth,
    ai,
    compare,
    unreadable,
    isBusy,
    problem,
    loginTarget,
    request,
  }
}
