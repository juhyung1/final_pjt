import { computed, ref, watch } from 'vue'
import { defineStore, storeToRefs } from 'pinia'
import http from '@/api/http'
import { useAuthStore } from '@/stores/auth'
import { useAiJob } from '@/composables/useAiJob'
import { assistantReply, assistantQuestion } from '../assistantResponse'
import { createLatestSelection } from '../latestSelection'
import { ASSISTANT_NOT_READY_NOTICE, canSendQuestion } from '../assistantConfig'
import type { AssistantAvailability, ChatMessage } from '../types/assistant'

const useAssistantStore = defineStore('assistant', () => {
  const auth = useAuthStore()
  const ai = useAiJob<unknown>()
  const isOpen = ref(false)
  const isEnabled = ref(false)
  const messages = ref<ChatMessage[]>([])
  const isReplying = computed(() => ['pending', 'running'].includes(ai.status.value))
  const canAsk = computed(() => auth.isLoggedIn && isEnabled.value)
  let nextId = 1
  let lastShownJob: number | null = null
  let generation = 0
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

  async function refreshAvailability() {
    const current = ++generation
    isEnabled.value = false
    if (!auth.isLoggedIn) {
      greeting()
      return
    }
    try {
      const { data } = await http.get<AssistantAvailability>('/assistant/config', {
        skipAuthRedirect: true,
        skipErrorToast: true,
      })
      if (current !== generation) return
      isEnabled.value = data.enabled === true
    } catch {
      // 서버가 없거나 꺼져 있으면 실제 답처럼 보이는 가짜 답을 만들지 않는다.
    }
    if (current === generation) greeting()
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
    },
    close: () => {
      isOpen.value = false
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
