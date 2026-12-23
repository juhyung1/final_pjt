import type { AiFeature } from '@/types/ai'

// AI 작업 오류 코드 → 사용자용 문구. 서버 문구(AiJobRunner.ERROR_MESSAGES)가 뜻이 잘 안 통하는 코드만 덮어쓰고,
// 모르는 코드는 서버 문구를 그대로 쓴다. 문구는 "원인 → 할 일" 순서이고 기술 용어를 쓰지 않는다.

const GENERIC: Record<string, string> = {
  AI_INVALID_OUTPUT:
    'AI가 만든 답이 형식에 맞지 않아 쓰지 못했어요. 한 번 더 시도해 주세요. 계속되면 글을 조금 늘리거나 고쳐 보세요.',
  AI_UNAVAILABLE: 'AI 서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.',
  AI_NOT_CONFIGURED:
    '지금은 AI 기능을 쓸 수 없어요. 준비가 끝난 뒤에 다시 이용해 주세요. 직접 쓰는 기능은 그대로 쓸 수 있어요.',
  AI_BUSY: '지금 AI를 쓰는 사람이 많아요. 잠시 후 다시 시도해 주세요.',
  AI_TIMEOUT: 'AI 답이 늦어지고 있어요. 다시 시도해 주세요. 계속되면 잠시 후에 해 보세요.',
  AI_JOB_FAILED: 'AI가 이번에는 결과를 만들지 못했어요. 한 번 더 시도해 주세요.',
  AI_JOB_CANCELLED: '중단한 요청이에요. 다시 시도하면 결과를 받을 수 있어요.',
  AI_JOB_NOT_RETRYABLE: '이 작업은 다시 시도할 수 없어요. 처음부터 다시 요청해 주세요.',
  NETWORK_ERROR: '서버에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.',
}

// AI_INVALID_OUTPUT 은 무엇을 만들다 실패했는지 알면 할 일을 더 구체적으로 안내할 수 있다.
const INVALID_OUTPUT_BY_FEATURE: Partial<Record<AiFeature, string>> = {
  ASSISTANT: '공개 자료로 답변을 정리하지 못했어요. 질문을 더 구체적으로 적어 주세요.',
  COVER_REVIEW: '첨삭 결과를 정리하지 못했어요. 글을 한두 문장 더 쓴 뒤 다시 시도해 주세요.',
  COVER_REWRITE:
    '다시 쓴 글을 정리하지 못했어요. 답을 조금 더 구체적으로 적은 뒤 다시 시도해 주세요.',
  COVER_DRAFT:
    '초안을 정리하지 못했어요. 문항과 고른 경험을 확인하고 다시 시도해 주세요. 계속되면 직접 써서 첨삭을 받아 보세요.',
  BRIEFING:
    '분석 요약을 정리하지 못했어요. 한 번 더 시도해 주세요. 계속되면 경험 기록을 더 쌓은 뒤 해 보세요.',
  EXPERIMENT:
    '실험 제안을 정리하지 못했어요. 한 번 더 시도해 주세요. 계속되면 직접 실험을 적어 보세요.',
  RETRO: '회고 코칭을 정리하지 못했어요. 회고 내용을 한두 문장 더 적은 뒤 다시 시도해 주세요.',
  POSTING_HELPER: '공고 도우미 답을 정리하지 못했어요. 한 번 더 시도해 주세요.',
  SKILL_TAG:
    '역량 추천을 정리하지 못했어요. 경험 내용을 조금 더 적은 뒤 다시 시도하거나 직접 골라 주세요.',
  EXTRACT: '공고에서 요구 역량을 정리하지 못했어요. 한 번 더 시도해 주세요.',
  JOB_COMPARE:
    '직무 비교를 정리하지 못했어요. 한 번 더 시도해 주세요. 계속되면 다른 직무 쌍으로 해 보세요.',
}

// 직무 비교 접수 단계(409·404·400)의 오류. 서버가 이유를 문장으로 주므로 서버 문구를 우선하고, 없을 때만 기본 문구를 쓴다.
const SERVER_FIRST: Record<string, string> = {
  JOB_COMPARE_INVALID: '서로 다른 직무 두 개를 골라 주세요.',
  JOB_ROLE_NOT_FOUND: '고른 직무를 찾지 못했어요. 직무를 다시 골라 주세요.',
  JOB_COMPARE_EVIDENCE_EMPTY: '비교할 근거가 없는 직무가 있어요. 다른 직무를 골라 주세요.',
}

/** 한도 초과는 서버 문구에 오늘 남은 횟수 같은 정보가 있어 서버 문구를 우선한다. 없을 때만 기본 문구. */
const RATE_LIMIT_FALLBACK = '오늘 쓸 수 있는 AI 횟수를 다 썼어요. 내일 다시 이용해 주세요.'

export function aiErrorMessage(
  code: string | undefined,
  feature: AiFeature | undefined,
  serverMessage?: string,
): string {
  if (code === 'AI_RATE_LIMITED') return serverMessage || RATE_LIMIT_FALLBACK
  if (code === 'AI_INVALID_OUTPUT') {
    return (feature && INVALID_OUTPUT_BY_FEATURE[feature]) || GENERIC.AI_INVALID_OUTPUT
  }
  if (code && Object.hasOwn(SERVER_FIRST, code)) return serverMessage || SERVER_FIRST[code]
  if (code && Object.hasOwn(GENERIC, code)) return GENERIC[code]
  return serverMessage || GENERIC.AI_JOB_FAILED
}

/**
 * [다시 시도] 버튼을 보일지. 하루 한도를 넘긴 429(AI_RATE_LIMITED)는 같은 날 다시 보내도 늘 실패해서 숨긴다.
 * 형식 오류(AI_INVALID_OUTPUT)·네트워크 오류·시간 초과는 다시 보내면 될 수 있어 보인다.
 */
export function canRetryAiError(
  error: { code?: string; status?: number } | null | undefined,
): boolean {
  return !(error?.code === 'AI_RATE_LIMITED' || error?.status === 429)
}

/** 실패 띠의 칩. 모두 "실패"로 쓰면 한도 초과·잠시 후 다시 같은 실제 상태가 가려진다. */
export interface AiFailureChip {
  label: string
  tone: 'warning' | 'danger'
}

export function aiFailureChip(code: string | undefined, status?: number): AiFailureChip {
  if (code === 'AI_RATE_LIMITED' || status === 429) return { label: '한도 초과', tone: 'warning' }
  switch (code) {
    case 'AI_UNAVAILABLE':
    case 'AI_BUSY':
    case 'NETWORK_ERROR':
      return { label: '잠시 후 다시', tone: 'warning' }
    case 'AI_JOB_CANCELLED':
      return { label: '중단', tone: 'warning' }
    case 'AI_NOT_CONFIGURED':
      return { label: '준비 중', tone: 'warning' }
    default:
      return { label: '실패', tone: 'danger' }
  }
}
