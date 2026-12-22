// AI 도우미(챗봇)의 mock 응답: GET /assistant/config 와 ASSISTANT 작업 결과(POST /ai-jobs).
// 켜짐 여부는 서버처럼 운영자 스위치(mock/admin.js)를 따른다. 답은 화면 확인용 가짜 글이고 실제 AI 답변이 아니다.
import { isAssistantActive } from './admin.js'

const MAX_QUESTION_LENGTH = 500

export function assistantConfig() {
  return { enabled: isAssistantActive(), maxQuestionLength: MAX_QUESTION_LENGTH }
}

/**
 * GET /assistant/history. jobs 는 로그인한 회원의 ASSISTANT 작업 화면(jobView) 전부다.
 * 완료된 질문·답만 최신이 먼저이고, hasMore 는 afterId 와 상관없이 준 항목보다 오래된 것이 있는지다.
 */
export function assistantHistory(jobs, params = {}) {
  const size = Number(params.size) || 10
  const beforeId = params.beforeId == null ? Infinity : Number(params.beforeId)
  const afterId = params.afterId == null ? 0 : Number(params.afterId)
  const done = jobs.filter((job) => job.status === 'SUCCEEDED').sort((a, b) => b.id - a.id)
  const page = done.filter((job) => job.id < beforeId && job.id > afterId).slice(0, size)
  const oldest = page.at(-1)?.id ?? Math.min(beforeId, afterId + 1)
  return {
    items: page.map((job) => ({ jobId: job.id, result: job.result })),
    hasMore: done.some((job) => job.id < oldest),
    latestJobId: jobs.length ? Math.max(...jobs.map((job) => job.id)) : null,
  }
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

/** 서버(AssistantValidator)와 같은 모양의 결과. '날씨'를 물으면 안내 링크가 붙은 거절 답이다. */
export function assistantResult(question) {
  if (question.includes('날씨')) {
    return {
      status: 'OUT_OF_SCOPE',
      question,
      text: '테스트용 거절 답변이에요. (mock)\n서비스 이용법·공고·직무 질문에 답할 수 있어요.',
      sources: [{ label: '공고 목록', text: '공고를 찾아볼 수 있어요.', to: '/postings' }],
    }
  }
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
