import { ref } from 'vue'
import { HISTORY_PAGE_SIZE, parseHistory, readStart, writeStart } from '../assistantHistory.ts'
import { createLatestSelection } from '../latestSelection.ts'
import type { HistoryEntry, HistoryParams, HistoryStatus } from '../types/assistant'

interface Options {
  request: (params: HistoryParams) => Promise<unknown>
  /** 받은 대화를 지금 대화 위에 넣는다 */
  show: (entries: HistoryEntry[]) => void
}

/** 최근 대화를 나눠 불러오는 상태와 '새 대화' 시작점. 계정이 바뀌면 reset() 으로 모두 지운다. */
export function useAssistantHistory({ request, show }: Options) {
  const status = ref<HistoryStatus>('idle')
  const hasMore = ref(false)
  const start = ref<number | null>(null)
  const selection = createLatestSelection()
  let owner: number | null = null
  // 자동으로 한 번 불러왔거나, 알림·새 대화로 자동 불러오기가 필요 없어졌는지
  let isStarted = false
  let cursor: number | null = null
  let latestJobId = 0
  let lastParams: HistoryParams | null = null

  /** 새 요청을 막고, 가는 중인 요청의 응답은 버린다 */
  function drop() {
    selection.invalidate()
    status.value = 'idle'
    lastParams = null
  }

  function reset(userId: number | null) {
    drop()
    owner = userId
    start.value = userId === null ? null : readStart(userId)
    hasMore.value = false
    isStarted = false
    cursor = null
    latestJobId = start.value ?? 0
  }

  function note(jobId: number | null) {
    if (jobId !== null && jobId > latestJobId) latestJobId = jobId
  }

  async function load(params: HistoryParams) {
    const token = selection.start()
    lastParams = params
    status.value = 'loading'
    try {
      const page = parseHistory(await request(params))
      if (!selection.isCurrent(token)) return
      if (!page) throw new Error('invalid history')
      note(page.latestJobId)
      if (page.oldestId !== null) cursor = Math.min(cursor ?? page.oldestId, page.oldestId)
      hasMore.value = page.hasMore
      show(page.entries)
      status.value = 'idle'
    } catch {
      if (selection.isCurrent(token)) status.value = 'failed'
    }
  }

  async function loadFirst() {
    if (owner === null || isStarted) return
    isStarted = true
    await load({ size: HISTORY_PAGE_SIZE, afterId: start.value ?? undefined })
  }

  async function loadMore() {
    if (!hasMore.value || status.value === 'loading') return
    const beforeId = cursor ?? (start.value === null ? undefined : start.value + 1)
    await load({ size: HISTORY_PAGE_SIZE, beforeId })
  }

  async function retry() {
    if (status.value === 'failed' && lastParams) await load(lastParams)
  }

  /** 알림으로 답 하나만 연 대화. 그보다 오래된 것은 '더 보기'로만 불러온다. */
  async function focusJob(jobId: number) {
    drop()
    isStarted = true
    cursor = jobId
    hasMore.value = true
    const userId = owner
    // 여기서 '새 대화'를 누를 수 있어서 가장 최근 작업 번호만 알아 둔다
    try {
      const page = parseHistory(await request({ size: 1 }))
      if (userId === owner) note(page?.latestJobId ?? null)
    } catch {
      // 모르면 지금 보이는 작업 번호까지를 시작점으로 쓴다
    }
  }

  /** 지금까지의 대화를 옛 대화로 넘긴다 */
  function startOver() {
    drop()
    isStarted = true
    cursor = null
    if (owner !== null && latestJobId > 0) {
      start.value = latestJobId
      writeStart(owner, latestJobId)
    }
    hasMore.value = start.value !== null
  }

  return { status, hasMore, start, reset, note, loadFirst, loadMore, retry, focusJob, startOver }
}
