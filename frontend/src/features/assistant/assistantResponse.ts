import type { ChatReply, ChatSource } from './types/assistant'

// 안내할 수 있는 화면. 쿼리·바깥 주소가 섞이지 않게 처음부터 끝까지 정확히 일치해야 한다.
const SOURCE_PATH =
  /^\/(?:jobs(?:\/(?:\d+|compare))?|postings(?:\/\d+)?|analysis(?:\/progress)?|experiences|experiments(?:\/challenges)?|team|shares|scraps|community|schedules|notifications|me|settings|github)$/

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function assistantJobId(value: unknown): number | null {
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) return null
  const id = Number(value)
  return Number.isSafeInteger(id) ? id : null
}

/**
 * 알림으로 연 결과의 ?assistantJobId 를 처리한 뒤 주소에서 지운다. 지우지 않으면 패널을 닫고 같은
 * 알림을 다시 눌러도 주소가 그대로라 watch 가 반응하지 않는다. 다른 쿼리는 그대로 둔다.
 */
export function withoutAssistantJobId<T extends Record<string, unknown>>(
  query: T,
): Omit<T, 'assistantJobId'> {
  const { assistantJobId: _consumed, ...rest } = query
  return rest
}

export function assistantQuestion(value: unknown): string | null {
  return record(value) && typeof value.question === 'string' ? value.question : null
}

/** 서버가 조립한 공개 직무·공고와 알려진 서비스 경로만 링크로 허용한다. */
export function assistantReply(value: unknown): ChatReply | null {
  if (!record(value) || typeof value.text !== 'string' || !value.text.trim()) return null
  if (!['ANSWERED', 'OUT_OF_SCOPE', 'INSUFFICIENT_EVIDENCE'].includes(String(value.status)))
    return null
  if (!Array.isArray(value.sources)) return null
  const sources: ChatSource[] = []
  for (const source of value.sources) {
    if (!record(source) || typeof source.label !== 'string' || typeof source.text !== 'string')
      return null
    if (typeof source.to !== 'string' || !SOURCE_PATH.test(source.to)) return null
    sources.push({ label: source.label, text: source.text, to: source.to })
  }
  if (value.status === 'ANSWERED' && sources.length === 0) return null
  if (value.status === 'ANSWERED') return { text: value.text, sources }
  return { text: value.text, sources, ...(sources.length > 0 && { isGuide: true }) }
}
