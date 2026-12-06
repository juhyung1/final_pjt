// AI 도우미의 가짜 답변. 서버에 대화 API 가 생기면 이 파일 대신 API 응답을 쓴다(docs 의 임시 처리 목록 참고).
// Figma "챗봇 / 패널"의 예시 문장과 추천 질문 3개를 그대로 썼다.
import type { ChatReply } from './types/assistant'

export const SUGGESTED_QUESTIONS = [
  '내 공백 역량은?',
  '이번 주 마감 공고',
  '실험 추천해 줘',
] as const

export const GREETING: ChatReply = {
  text: '공고와 내 기록을 근거로 답해 드려요. 아래 추천 질문을 눌러 보거나 궁금한 점을 적어 주세요.',
  sources: [],
}

const REPLIES: Record<string, ChatReply> = {
  '내 공백 역량은?': {
    text: '백엔드 신입 공고가 자주 요구하는 REST API 설계와 테스트 작성 중, 테스트 작성 경험이 아직 적어요.',
    sources: ['근거 · 모노랩 백엔드 공고', '근거 · 내 경험 3건'],
  },
  '이번 주 마감 공고': {
    text: '이번 주에 마감되는 관심 공고는 「파인워크 백엔드 인턴」 1건이에요. 지원 일정에서 확인할 수 있어요.',
    sources: ['근거 · 내 관심 공고'],
  },
  '실험 추천해 줘': {
    text: '테스트 작성 경험을 채우려면 "API 하나에 단위 테스트 5개 붙이기"를 45분 실험으로 해 볼 수 있어요.',
    sources: ['근거 · 직무 분석 결과'],
  },
}

const DEFAULT_REPLY: ChatReply = {
  text: '백엔드 신입 공고에서 가장 자주 요구하는 역량은 REST API 설계와 테스트 작성이에요.',
  sources: ['근거 · 모노랩 백엔드 공고', '근거 · 내 경험 3건'],
}

/** 질문에 맞는 가짜 답변. 추천 질문이면 정해진 답, 아니면 기본 답이다. */
export function mockReply(question: string): ChatReply {
  return REPLIES[question.trim()] ?? DEFAULT_REPLY
}
