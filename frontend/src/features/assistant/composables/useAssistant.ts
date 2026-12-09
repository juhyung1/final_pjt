import { ref } from 'vue'
import { GREETING, mockReply } from '../assistantMock'
import { ASSISTANT_NOT_READY_NOTICE, ASSISTANT_READY, canSendQuestion } from '../assistantConfig'
import type { ChatMessage, ChatSource } from '../types/assistant'

// AI 도우미 대화 상태(앱 전체에서 하나, 다른 화면으로 가도 이어진다). 켜지면 답은 mock 이라 0.6초 뒤에 돌아온다.
// ASSISTANT_READY 가 false 인 동안은 첫 말풍선이 "준비 중" 안내이고 send() 는 아무것도 하지 않는다(mock 을 부르지 않는다).
const REPLY_DELAY_MS = 600

const isOpen = ref(false)
const isReplying = ref(false)
const messages = ref<ChatMessage[]>([
  ASSISTANT_READY
    ? { id: 1, role: 'bot', text: GREETING.text, sources: GREETING.sources }
    : { id: 1, role: 'bot', text: ASSISTANT_NOT_READY_NOTICE, sources: [] },
])
let nextId = 2

function push(role: ChatMessage['role'], text: string, sources: ChatSource[] = []) {
  messages.value = [...messages.value, { id: nextId++, role, text, sources }]
}

async function send(raw: string) {
  if (!canSendQuestion(raw, isReplying.value)) return
  const text = raw.trim()
  push('user', text)
  isReplying.value = true
  await new Promise((resolve) => setTimeout(resolve, REPLY_DELAY_MS))
  const reply = mockReply(text)
  push('bot', reply.text, reply.sources)
  isReplying.value = false
}

export function useAssistant() {
  return {
    isOpen,
    isReplying,
    messages,
    open: () => (isOpen.value = true),
    close: () => (isOpen.value = false),
    send,
  }
}
