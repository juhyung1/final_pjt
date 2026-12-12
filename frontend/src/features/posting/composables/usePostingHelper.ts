import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { normalizePostingHelper } from '@/api/postingHelper'
import { useAiJob } from '@/composables/useAiJob'
import { useAuthStore } from '@/stores/auth'
import { aiJobIdParam, isHelperJobOf } from '../aiJobEntry'
import { queryWithAiJobId, shouldOpenAiJob } from '@/utils/aiJobQuery'
import { helperRequestKey } from '@/utils/aiRequestKey'
import type { RawPostingHelper } from '@/types/posting'

/**
 * S-20 사이드 "AI 공고 도우미"의 상태. 한 번 요청으로 C4(한 줄 요약 + 내 공백 역량 3개)와 C3(예상 면접 질문 + 답할 경험)를 받는다.
 * 요청 한 번이 하루 AI 한도를 쓰므로 화면에 들어올 때 자동으로 요청하지 않고 버튼을 눌렀을 때만 요청한다.
 * 예외: 알림에서 ?aiJobId= 를 달고 들어오면 새 요청 없이 그 작업(GET)을 읽어 결과를 보여 준다. 없거나(404) 이 공고의 도우미 작업이 아니면 버튼 화면 그대로다.
 * 서버가 작업을 접수하면 주소에 ?aiJobId= 를 남긴다. 기다리는 중 새로고침해도 위 경로로 같은 작업을 이어서 기다린다.
 * 그 GET 이 돌아오기 전(opening)에도 isBusy 로 보고 새 요청을 막는다(버튼이 켜진 채면 저장된 작업 대신 새 요청이 나간다).
 */
export function usePostingHelper(getPostingId: () => number | string) {
  const route = useRoute()
  const router = useRouter()
  const auth = useAuthStore()
  const ai = useAiJob<RawPostingHelper>()

  const aiJobId = computed(() => aiJobIdParam(route.query.aiJobId))
  const opening = ref(false)
  let openSeq = 0

  async function openNotified() {
    if (!aiJobId.value || !auth.isLoggedIn) return
    // 이 화면이 방금 접수해 주소에 남긴 작업이면 다시 열지 않는다(대기 화면이 깜박이지 않게).
    if (!shouldOpenAiJob(aiJobId.value, ai.jobId.value)) return
    const postingId = Number(getPostingId())
    const seq = ++openSeq
    opening.value = true
    try {
      await ai.open(Number(aiJobId.value), 'POSTING_HELPER', { postingId }, (job) =>
        isHelperJobOf(job, postingId),
      )
    } catch {
      // 없는(404)·남의 작업이거나 읽지 못해도 버튼으로 새로 받을 수 있어서 조용히 넘어간다.
    } finally {
      if (seq === openSeq) opening.value = false
    }
  }

  // 서버가 작업을 접수하면 주소에 id 를 남긴다. 같은 공고 화면에 있을 때만 바꾼다.
  watch(
    () => ai.jobId.value,
    (id) => {
      if (route.name !== 'PostingDetail') return
      const next = queryWithAiJobId(route.query, id)
      if (next) router.replace({ query: next })
    },
  )

  // 다른 공고로 바뀌면 이전 공고의 결과는 버린다(서버 작업은 그대로 둔다). 알림으로 연 작업이 있으면 다시 읽는다.
  watch(getPostingId, () => {
    openSeq++
    opening.value = false
    ai.discard()
  })
  // 같은 공고에서 다른 알림 작업으로 바뀌면 이전 결과를 먼저 버린다(새 작업을 못 읽어도 이전 결과가 남지 않게).
  watch(aiJobId, (value) => {
    if (!shouldOpenAiJob(value, ai.jobId.value) && value !== '') return // 이 화면이 접수한 작업
    ai.discard()
  })
  watch([getPostingId, aiJobId], openNotified, { immediate: true })

  const isBusy = computed(() => opening.value || ['pending', 'running'].includes(ai.status.value))
  const helper = computed(() =>
    ai.status.value === 'succeeded' ? normalizePostingHelper(ai.result.value) : null,
  )

  // 결과를 보여 줄 때 쓰는 "생성 시각": 서버가 알려 준 작업 완료 시각이다(없으면 보여 주지 않는다).
  const finishedAt = computed(() => ai.finishedAt.value)

  // 같은 공고를 다시 열면 서버가 처음 작업을 돌려줘서 한도를 다시 쓰지 않는다.
  // 경험을 더한 뒤 새로 받고 싶을 때만 "다시 받기"로 새 키를 보낸다.
  function request(fresh = false) {
    if (opening.value) return
    const postingId = getPostingId()
    const key = helperRequestKey(postingId, fresh, Date.now())
    ai.start('POSTING_HELPER', { postingId: Number(postingId) }, { idempotencyKey: key })
  }

  // 자소서 초안·첨삭은 S-35 로 넘어간다. 요청은 그 화면에서 문항을 입력한 뒤에만 만든다.
  function openCoverLetter() {
    router.push({ name: 'CoverLetter', params: { id: getPostingId() } })
  }

  const loginTarget = computed(() => ({ path: '/login', query: { redirect: route.fullPath } }))

  return { auth, ai, isBusy, helper, finishedAt, loginTarget, request, openCoverLetter }
}
