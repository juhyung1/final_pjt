import type { RouteLocationRaw } from 'vue-router'

// AI 도우미 대화와 서버가 검증한 공개 근거의 화면 모델.
export type ChatRole = 'user' | 'bot'

/** 답변의 근거 칩. to 가 있으면 그 화면으로 가는 링크, 없으면 글자만 보인다. */
export interface ChatSource {
  label: string
  text?: string
  to?: RouteLocationRaw
}

export interface ChatMessage {
  id: number
  role: ChatRole
  text: string
  /** 답변의 근거 칩. 사용자 말풍선에는 없다 */
  sources: ChatSource[]
}

export interface ChatReply {
  text: string
  sources: ChatSource[]
}

export interface AssistantAvailability {
  enabled: boolean
  maxQuestionLength: number
}
