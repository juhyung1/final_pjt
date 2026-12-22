// AI 도우미(챗봇)의 mock 응답: GET /assistant/config 와 ASSISTANT 작업 결과(POST /ai-jobs).
// 켜짐 여부는 서버처럼 운영자 스위치(mock/admin.js)를 따른다. 답은 화면 확인용 가짜 글이고 실제 AI 답변이 아니다.
import { isAssistantActive } from './admin.js'

const MAX_QUESTION_LENGTH = 500

export function assistantConfig() {
  return { enabled: isAssistantActive(), maxQuestionLength: MAX_QUESTION_LENGTH }
}

/** 접수 전에 거절할 응답. 받아도 되면 null. */
export function checkAssistantRequest(body) {
  if (!isAssistantActive()) {
    return {
      status: 503,
      code: 'ASSISTANT_NOT_READY',
      message: 'AI 도우미는 준비 중이에요.',
    }
  }
  const question = typeof body.question === 'string' ? body.question.trim() : ''
  if (question && question.length <= MAX_QUESTION_LENGTH) return null
  return { status: 400, code: 'VALIDATION_FAILED', message: '질문을 500자 이내로 적어 주세요.' }
}

/** 서버(AssistantValidator)와 같은 모양의 결과. */
export function assistantResult(question) {
  return {
    status: 'ANSWERED',
    question,
    text: `테스트용 답변이에요. (mock)\n질문하신 "${question}"은 경험 기록 화면에서 확인할 수 있어요. 기록을 남기면 직무 분석과 자소서의 근거로 쓰여요.`,
    sources: [
      {
        label: '경험 기록',
        text: '경험 기록 화면에서 한 일과 배운 점을 남길 수 있어요.',
        to: '/experiences',
      },
    ],
  }
}
