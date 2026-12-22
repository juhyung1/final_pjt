// 챗봇의 최근 대화와 '새 대화' 시작점 규칙(순수 함수).
import { assistantQuestion, assistantReply } from './assistantResponse.ts'
import type { ChatMessage, HistoryEntry, HistoryPage } from './types/assistant'

export const HISTORY_PAGE_SIZE = 10

function positiveId(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0
}

/** 서버 응답(최신이 먼저)을 화면 순서로 바꾼다. 응답 모양 자체가 다르면 null. */
export function parseHistory(data: unknown): HistoryPage | null {
  const body = data as { items?: unknown; hasMore?: unknown; latestJobId?: unknown } | null
  if (!body || !Array.isArray(body.items)) return null
  const entries = new Map<number, HistoryEntry>()
  let oldestId: number | null = null
  for (const item of body.items as unknown[]) {
    const { jobId, result } = (item ?? {}) as { jobId?: unknown; result?: unknown }
    if (!positiveId(jobId)) continue
    oldestId = Math.min(oldestId ?? jobId, jobId)
    const question = assistantQuestion(result)
    const reply = assistantReply(result)
    if (question?.trim() && reply) entries.set(jobId, { jobId, question, reply })
  }
  return {
    entries: [...entries.values()].sort((a, b) => a.jobId - b.jobId),
    oldestId,
    hasMore: body.hasMore === true,
    latestJobId: positiveId(body.latestJobId) ? body.latestJobId : null,
  }
}

/** 질문·답 말풍선으로 바꾼다. 이미 화면에 있는 작업(hidden)은 뺀다. */
export function historyMessages(
  entries: HistoryEntry[],
  hidden: ReadonlySet<number>,
  nextId: () => number,
): ChatMessage[] {
  return entries
    .filter(({ jobId }) => !hidden.has(jobId))
    .flatMap(({ jobId, question, reply }) => [
      { id: nextId(), role: 'user' as const, text: question, sources: [], jobId },
      { id: nextId(), role: 'bot' as const, ...reply, jobId },
    ])
}

/** 첫 안내 말풍선은 맨 위에 두고, 그 바로 아래(지금 대화의 위)에 이력을 넣는다. */
export function insertHistory(messages: ChatMessage[], older: ChatMessage[]): ChatMessage[] {
  return [...messages.slice(0, 1), ...older, ...messages.slice(1)]
}

/** '여기부터 새 대화' 구분선을 아래에 둘 말풍선의 id. 시작점보다 오래된 대화가 안 보이면 null. */
export function dividerAfter(messages: ChatMessage[], start: number | null): number | null {
  if (start === null) return null
  const older = messages.filter((m) => m.jobId !== undefined && m.jobId <= start)
  return older.at(-1)?.id ?? null
}

/**
 * 이어 묻는 질문에 함께 보낼 시작점. 화면에 보이는 이번 대화의 첫 작업 바로 앞 번호이고, 서버는 그 뒤의 본인 질문만 본다.
 * 보이는 앞 대화가 없으면 undefined(이어받지 않는다).
 */
export function contextStart(messages: ChatMessage[], start: number | null): number | undefined {
  const ids = messages.flatMap(({ jobId }) => (jobId && jobId > (start ?? 0) ? [jobId] : []))
  return ids.length ? Math.min(...ids) - 1 : undefined
}

export const startKey = (userId: number) => `fitroute:assistant-start:${userId}`

// 저장소를 못 쓰는 브라우저(사생활 보호 창 등)는 localStorage 를 읽는 것부터 던질 수 있다.
type OpenStorage = () => Pick<Storage, 'getItem' | 'setItem'>
const browserStorage: OpenStorage = () => localStorage

/** 새 대화를 누른 시점의 작업 번호. 양의 정수만 읽고 그 밖에는 null. */
export function readStart(userId: number, open: OpenStorage = browserStorage): number | null {
  try {
    const raw = open().getItem(startKey(userId))
    if (!raw || !/^[1-9]\d*$/.test(raw)) return null
    const value = Number(raw)
    return positiveId(value) ? value : null
  } catch {
    return null
  }
}

export function writeStart(userId: number, start: number, open: OpenStorage = browserStorage) {
  try {
    open().setItem(startKey(userId), String(start))
  } catch {
    // 저장하지 못하면 이번 방문 동안만 새 대화를 유지한다
  }
}
