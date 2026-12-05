import { computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { normalizePostingHelper } from '@/api/postingHelper'
import { useAiJob } from '@/composables/useAiJob'
import { useAuthStore } from '@/stores/auth'
import type { RawPostingHelper } from '@/types/posting'

/**
 * S-20 사이드 "AI 공고 도우미"의 상태. 한 번 요청으로 C4(한 줄 요약 + 내 공백 역량 3개)와 C3(예상 면접 질문 + 답할 경험)를 받는다.
 * 요청 한 번이 하루 AI 한도를 쓰므로 화면에 들어올 때 자동으로 요청하지 않고 버튼을 눌렀을 때만 요청한다.
 */
export function usePostingHelper(getPostingId: () => number | string) {
  const route = useRoute()
  const router = useRouter()
  const auth = useAuthStore()
  const ai = useAiJob<RawPostingHelper>()

  // 다른 공고로 바뀌면 이전 공고의 결과는 버린다(서버 작업은 그대로 둔다).
  watch(getPostingId, () => ai.cancel())

  const isBusy = computed(() => ['pending', 'running'].includes(ai.status.value))
  const helper = computed(() =>
    ai.status.value === 'succeeded' ? normalizePostingHelper(ai.result.value) : null,
  )

  // 같은 공고를 다시 열면 서버가 처음 작업을 돌려줘서 한도를 다시 쓰지 않는다.
  // 경험을 더한 뒤 새로 받고 싶을 때만 "다시 받기"로 새 키를 보낸다.
  function request(fresh = false) {
    const postingId = getPostingId()
    const key = `posting-helper-${postingId}${fresh ? `-${Date.now()}` : ''}`
    ai.start('POSTING_HELPER', { postingId: Number(postingId) }, { idempotencyKey: key })
  }

  // 자소서 초안·첨삭은 S-35 로 넘어간다. 요청은 그 화면에서 문항을 입력한 뒤에만 만든다.
  function openCoverLetter() {
    router.push({ name: 'CoverLetter', params: { id: getPostingId() } })
  }

  const loginTarget = computed(() => ({ path: '/login', query: { redirect: route.fullPath } }))

  return { auth, ai, isBusy, helper, loginTarget, request, openCoverLetter }
}
