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
  /** 거절 답의 링크는 근거가 아니라 바로가기로 보인다 */
  isGuide?: boolean
  /** 이 말풍선이 속한 AI 작업 번호. 새 대화 구분선 위치를 정할 때 쓴다 */
  jobId?: number
}

export interface ChatReply {
  text: string
  sources: ChatSource[]
  isGuide?: boolean
}

/** GET /assistant/history 의 조건 */
export interface HistoryParams {
  size: number
  beforeId?: number
  afterId?: number
}

export interface HistoryEntry {
  jobId: number
  question: string
  reply: ChatReply
}

export interface HistoryPage {
  /** 오래된 것부터. 형식이 맞지 않는 항목은 빠져 있다 */
  entries: HistoryEntry[]
  /** 받은 항목 중 가장 오래된 작업 번호(건너뛴 항목 포함). 없으면 null */
  oldestId: number | null
  hasMore: boolean
  latestJobId: number | null
}

export type HistoryStatus = 'idle' | 'loading' | 'failed'

export interface AssistantAvailability {
  enabled: boolean
  maxQuestionLength: number
}
