import type { RouteLocationRaw } from 'vue-router'

// AI 도우미(챗봇) 대화. 서버 API 가 아직 없어 화면 안에서만 쓰는 모양이다(확인 필요: 서버 응답 모양).
export type ChatRole = 'user' | 'bot'

/** 답변의 근거 칩. to 가 있으면 그 화면으로 가는 링크, 없으면 글자만 보인다. */
export interface ChatSource {
  label: string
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
