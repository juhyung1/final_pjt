import { computed, ref, watch } from 'vue'
import { defineStore, storeToRefs } from 'pinia'
import http from '@/api/http'
import { useAuthStore } from '@/stores/auth'
import { useAiJob } from '@/composables/useAiJob'
import { assistantReply, assistantQuestion } from '../assistantResponse'
import { createLatestSelection } from '../latestSelection'
import {
  ASSISTANT_NOT_READY_NOTICE,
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
  let generation = 0
  let recheckSeq = 0
  let reopened = false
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

  async function refreshAvailability() {
    const current = ++generation
    isEnabled.value = false
    if (!auth.isLoggedIn) {
      greeting()
      return
    }
    const enabled = await fetchEnabled()
    if (current !== generation) return
    isEnabled.value = enabled === true
    greeting()
  }

  /**
   * 패널을 열 때 다시 확인한다. 운영자가 스위치를 켠 뒤 새로고침 없이도 쓸 수 있게 하되,
   * 대화 중인 말풍선은 지우지 않는다(첫 안내 말풍선만 있으면 새 상태에 맞게 바꾼다).
   * 확인에 실패하면 현재 상태를 그대로 둔다.
   */
  async function recheckAvailability() {
    if (!auth.isLoggedIn) return
    // generation 은 올리지 않는다: 올리면 이미 가던 refreshAvailability 의 결과가 버려져, 이 확인이 실패·무변화일 때 입력이 계속 막힌다.
    // 계정 전환·새 refresh 가 끼어들었거나 더 새로운 recheck 가 있으면 이 결과는 버린다.
    const at = generation
    const mine = ++recheckSeq
    const enabled = await fetchEnabled()
    if (at !== generation || mine !== recheckSeq) return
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
      lastShownJob = null
      nextId = 1
      isEnabled.value = false
      greeting()
      void refreshAvailability()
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
    await refreshAvailability()
    if (owner !== auth.user?.id || !selection.isCurrent(token)) return
    ai.discard()
    reopened = true
    lastShownJob = null
    isOpen.value = true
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
      void recheckAvailability()
    },
    close: () => {
      isOpen.value = false
      // 답을 기다리는 중에 닫으면 기다리기를 멈춘다. 계속 폴링하면 보이지 않는 결과를 "봤다"고 서버에 알려 완료 알림이 읽음 처리된다.
      // 작업은 서버에서 끝나고 알림으로 오며, 다시 열면 "결과 다시 보기"로 이어 읽는다.
      if (shouldStopWaitingOnClose(ai.status.value)) ai.cancel()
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
