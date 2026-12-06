// AI 도우미(챗봇) 대화. 서버 API 가 아직 없어 화면 안에서만 쓰는 모양이다(확인 필요: 서버 응답 모양).
export type ChatRole = 'user' | 'bot'

export interface ChatMessage {
  id: number
  role: ChatRole
  text: string
  /** 답변의 근거 칩("근거 · 모노랩 백엔드 공고"). 사용자 말풍선에는 없다 */
  sources: string[]
}

export interface ChatReply {
  text: string
  sources: string[]
}
