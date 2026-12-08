import { ref } from 'vue'
import { GREETING, mockReply } from '../assistantMock'
import type { ChatMessage, ChatSource } from '../types/assistant'

// AI 도우미 대화 상태(앱 전체에서 하나, 다른 화면으로 가도 이어진다). 답은 mock 이라 0.6초 뒤에 돌아온다.
const REPLY_DELAY_MS = 600

const isOpen = ref(false)
const isReplying = ref(false)
const messages = ref<ChatMessage[]>([
  { id: 1, role: 'bot', text: GREETING.text, sources: GREETING.sources },
])
let nextId = 2

function push(role: ChatMessage['role'], text: string, sources: ChatSource[] = []) {
  messages.value = [...messages.value, { id: nextId++, role, text, sources }]
}

async function send(raw: string) {
  const text = raw.trim()
  if (!text || isReplying.value) return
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
