// AI 도우미의 임시 답변. 서버에 대화 API 가 없어서(12/18 동결 뒤로 미룸) 앱 사용법만 안내한다.
// 공고·회사·경험 건수 같은 사실은 말하지 않는다. 서버 대화 API 가 생기면 이 파일 대신 API 응답을 쓴다.
import type { ChatReply } from './types/assistant'

export type AssistantIntent = 'analysis' | 'record' | 'experiment' | 'posting' | 'schedule' | 'team'

interface IntentRule {
  intent: AssistantIntent
  keywords: readonly string[]
  reply: ChatReply
}

// 위에 있는 규칙이 먼저 맞는다("마감 공고" 같은 질문은 공고 목록이 아니라 내 일정으로 간다).
const RULES: readonly IntentRule[] = [
  {
    intent: 'schedule',
    keywords: ['일정', '마감', '캘린더', '달력'],
    reply: {
      text: '지원 관리에서 지원하려는 공고의 마감과 전형 일정을 달력으로 모아 볼 수 있어요.',
      sources: [{ label: '지원 관리', to: '/schedules' }],
    },
  },
  {
    intent: 'posting',
    keywords: ['공고', '자소서', '자기소개서', '첨삭'],
    reply: {
      text: '공고 목록에서 관심 있는 공고를 열면 요구 역량을 볼 수 있고, 공고 상세에서 자소서 초안과 첨삭도 쓸 수 있어요.',
      sources: [{ label: '공고 목록', to: '/postings' }],
    },
  },
  {
    intent: 'experiment',
    keywords: ['실험', '제안', '추천'],
    reply: {
      text: '실험 제안에서 부족한 역량을 채울 짧은 실험을 받아 볼 수 있어요. 끝난 뒤에는 회고를 남겨 보세요.',
      sources: [{ label: '실험 제안', to: '/experiments/proposals' }],
    },
  },
  {
    intent: 'team',
    keywords: ['팀', '공유', '멘토', '링크'],
    reply: {
      text: '팀에서 함께 쓰는 기록을 보고, 공유 관리에서 멘토에게 읽기 전용 링크를 만들어 줄 수 있어요.',
      sources: [
        { label: '팀', to: '/team' },
        { label: '공유 관리', to: '/shares' },
      ],
    },
  },
  {
    intent: 'analysis',
    keywords: ['분석', '직무', '역량', '공백', '부족'],
    reply: {
      text: '직무 분석에서 직무를 고르면 요구 역량과 내 기록을 견주어 부족한 부분을 볼 수 있어요.',
      sources: [{ label: '직무 분석', to: '/analysis' }],
    },
  },
  {
    intent: 'record',
    keywords: ['경험', '기록', '작성', '쓰기', '일지'],
    reply: {
      text: '경험 기록을 쓰면 직무 분석과 자소서의 근거로 쓰여요. 새 경험은 기록하기에서 남길 수 있어요.',
      sources: [{ label: '경험 기록하기', to: '/experiences/new' }],
    },
  },
]

export const SUGGESTED_QUESTIONS = [
  '직무 분석은 어떻게 해요?',
  '경험은 어디에 기록해요?',
  '실험은 어떻게 받아요?',
] as const

export const GREETING: ChatReply = {
  text: '앱 사용법을 안내해 드려요. 아래 추천 질문을 눌러 보거나 궁금한 점을 적어 주세요.',
  sources: [],
}

export const FALLBACK_REPLY: ChatReply = {
  text: '아직 사용법 질문만 답할 수 있어요. 아래 질문을 눌러 보세요.',
  sources: [],
}

/** 질문에서 의도를 찾는다. 맞는 키워드가 없으면 null. 대소문자와 공백은 무시한다. */
export function detectIntent(question: string): AssistantIntent | null {
  const text = question.toLowerCase().replace(/\s+/g, '')
  return RULES.find((rule) => rule.keywords.some((word) => text.includes(word)))?.intent ?? null
}

/** 질문에 맞는 사용법 안내. 맞는 의도가 없으면 추천 질문을 안내하는 한 줄이다. */
export function mockReply(question: string): ChatReply {
  const intent = detectIntent(question)
  return RULES.find((rule) => rule.intent === intent)?.reply ?? FALLBACK_REPLY
}
