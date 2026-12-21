import { computed, ref, watch } from 'vue'
import { defineStore, storeToRefs } from 'pinia'
import http from '@/api/http'
import { useAuthStore } from '@/stores/auth'
import { useAiJob } from '@/composables/useAiJob'
import { assistantReply, assistantQuestion } from '../assistantResponse'
import { createLatestSelection } from '../latestSelection'
import {
  ASSISTANT_NOT_READY_NOTICE,
  createAvailabilityGate,
  canSendQuestion,
  isReplyingStatus,
  recheckOutcome,
  shouldStopWaitingOnClose,
} from '../assistantConfig'
import type { AssistantAvailability, ChatMessage } from '../types/assistant'

const useAssistantStore = defineStore('assistant', () => {
  const auth = useAuthStore()
  const ai = useAiJob<unknown>()
  const isOpen = ref(false)
  const isEnabled = ref(false)
  const messages = ref<ChatMessage[]>([])
  const isReplying = computed(() => isReplyingStatus(ai.status.value))
  const canAsk = computed(() => auth.isLoggedIn && isEnabled.value)
  let nextId = 1
  let lastShownJob: number | null = null
  const gate = createAvailabilityGate()
  let reopened = false
  // 알림으로 연 결과를 읽어 오는 중인 openJob 의 번호표. 닫을 때 이 요청을 끊으려고 둔다(그동안 상태는 idle 이다).
  let openingToken: number | null = null
  const selection = createLatestSelection()

  function greeting() {
    messages.value = [
      {
        id: nextId++,
        role: 'bot',
        sources: [],
        text: !auth.isLoggedIn
          ? '로그인하면 서비스 이용법과 직무 정보를 질문할 수 있어요.'
          : isEnabled.value
            ? '서비스 이용법과 공개 직무 자료로 답해 드려요. 개인 기록은 읽지 않으며, 질문마다 하루 AI 한도를 사용해요. 각 질문은 독립적으로 답해요.'
            : ASSISTANT_NOT_READY_NOTICE,
      },
    ]
  }

  /** 켜짐 여부를 서버에서 읽는다. 읽지 못하면 null. */
  async function fetchEnabled(): Promise<boolean | null> {
    try {
      const { data } = await http.get<AssistantAvailability>('/assistant/config', {
        skipAuthRedirect: true,
        skipErrorToast: true,
      })
      return data.enabled === true
    } catch {
      // 서버가 없거나 꺼져 있으면 실제 답처럼 보이는 가짜 답을 만들지 않는다.
      return null
    }
  }

  /**
   * 켜짐 여부를 읽어 반영한다. 계정 전환 때의 첫 확인, 패널을 열 때의 재확인, 알림으로 열 때의 확인이 모두 여기를 지난다.
   * 번호표(gate)로 가장 새 응답만 반영하고, 확인에 실패하면 현재 상태를 그대로 둔다.
   * 대화가 시작됐으면 말풍선은 지우지 않고(recheckOutcome), 첫 안내 말풍선만 있을 때만 새 상태의 안내로 바꾼다.
   */
  async function syncAvailability() {
    if (!auth.isLoggedIn) return
    const ticket = gate.start()
    const enabled = await fetchEnabled()
    if (!gate.accept(ticket, enabled)) return
    const outcome = recheckOutcome(enabled, isEnabled.value, messages.value.length)
    if (!outcome) return
    isEnabled.value = outcome.enabled
    if (outcome.greeting) greeting()
  }

  watch(
    () => auth.user?.id ?? null,
    () => {
      selection.invalidate()
      ai.discard()
      gate.reset()
      lastShownJob = null
      nextId = 1
      isEnabled.value = false
      greeting()
      void syncAvailability()
    },
    { immediate: true },
  )

  watch(ai.status, (status) => {
    if (status !== 'succeeded' || ai.jobId.value === lastShownJob) return
    lastShownJob = ai.jobId.value
    if (reopened) {
      const question = assistantQuestion(ai.result.value)
      if (question) messages.value.push({ id: nextId++, role: 'user', text: question, sources: [] })
      reopened = false
    }
    const reply = assistantReply(ai.result.value)
    messages.value.push({
      id: nextId++,
      role: 'bot',
      ...(reply ?? {
        text: '답변 형식을 확인하지 못했어요. 잠시 후 다시 질문해 주세요.',
        sources: [],
      }),
    })
  })

  async function send(raw: string) {
    if (!canSendQuestion(raw, isReplying.value, canAsk.value)) return
    selection.invalidate()
    ai.discard()
    reopened = false
    const text = raw.trim()
    messages.value.push({ id: nextId++, role: 'user', text, sources: [] })
    await ai.start('ASSISTANT', { question: text })
  }

  async function openJob(id: number) {
    if (!auth.isLoggedIn || !Number.isSafeInteger(id) || id < 1) return
    const token = selection.start()
    const owner = auth.user?.id
    await syncAvailability()
    if (owner !== auth.user?.id || !selection.isCurrent(token)) return
    ai.discard()
    reopened = true
    lastShownJob = null
    // 알림으로 연 결과는 새 대화로 보여 준다(이전 말풍선을 비운다). 켜짐 여부는 위에서 읽은 값을 쓴다.
    greeting()
    isOpen.value = true
    openingToken = token
    try {
      const accepted = await ai.open(id, 'ASSISTANT', {}, (job) => job.feature === 'ASSISTANT')
      if (!accepted && owner === auth.user?.id && selection.isCurrent(token)) {
        messages.value.push({
          id: nextId++,
          role: 'bot',
          text: 'AI 도우미의 작업이 아니에요.',
          sources: [],
        })
      }
    } catch {
      if (owner === auth.user?.id && selection.isCurrent(token))
        messages.value.push({
          id: nextId++,
          role: 'bot',
          text: '답변을 열 수 없어요. 작업이 삭제됐거나 접근할 수 없는 결과예요.',
          sources: [],
        })
    } finally {
      if (openingToken === token) openingToken = null
    }
  }

  return {
    isOpen,
    isEnabled,
    canAsk,
    isReplying,
    messages,
    status: ai.status,
    error: ai.error,
    stoppedWaiting: ai.stoppedWaiting,
    send,
    openJob,
    retry: ai.retry,
    cancel: ai.cancel,
    resume: ai.resume,
    open: () => {
      isOpen.value = true
      void syncAvailability()
    },
    close: () => {
      isOpen.value = false
      // 답을 기다리는 중에 닫으면 기다리기를 멈춘다. 계속 폴링하면 보이지 않는 결과를 "봤다"고 서버에 알려 완료 알림이 읽음 처리된다.
      // 작업은 서버에서 끝나고 알림으로 오며, 다시 열면 "결과 다시 보기"로 이어 읽는다.
      // 알림으로 연 결과를 아직 읽어 오는 중이면 그 요청도 끊는다. 번호표를 무효로 해 늦게 온 응답·오류 말풍선을 버린다.
      const isOpeningJob = openingToken !== null
      if (isOpeningJob) {
        selection.invalidate()
        openingToken = null
      }
      if (shouldStopWaitingOnClose(ai.status.value, isOpeningJob)) ai.cancel()
    },
  }
})

export function useAssistant() {
  const store = useAssistantStore()
  return {
    ...storeToRefs(store),
    send: store.send,
    openJob: store.openJob,
    open: store.open,
    close: store.close,
    retry: store.retry,
    cancel: store.cancel,
    resume: store.resume,
  }
}
