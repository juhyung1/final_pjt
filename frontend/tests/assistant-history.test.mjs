import assert from 'node:assert/strict'
import test from 'node:test'
import {
  contextStart,
  dividerAfter,
  historyMessages,
  insertHistory,
  parseHistory,
  readStart,
  startKey,
  writeStart,
} from '../src/features/assistant/assistantHistory.ts'
import { useAssistantHistory } from '../src/features/assistant/composables/useAssistantHistory.ts'
import { assistantHistory } from '../src/api/mock/assistant.js'

const result = (question, status = 'ANSWERED') => ({
  status,
  question,
  text: `${question} 답`,
  sources: [{ label: '팀', text: '팀 화면', to: '/team' }],
})
const item = (jobId) => ({ jobId, result: result(`질문 ${jobId}`) })
const body = (ids, extra = {}) => ({
  items: ids.map(item),
  hasMore: false,
  latestJobId: ids.length ? Math.max(...ids) : null,
  ...extra,
})
const counter = () => {
  let id = 100
  return () => id++
}
const greeting = { id: 1, role: 'bot', text: '안내', sources: [] }

function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial))
  const storage = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  }
  return { data, open: () => storage }
}

test('최신이 먼저인 응답을 오래된 것부터 질문·답 말풍선으로 첫 안내 아래에 넣는다', () => {
  const page = parseHistory(body([9, 7], { hasMore: true }))
  assert.deepEqual([page.oldestId, page.hasMore, page.latestJobId], [7, true, 9])
  const asked = { id: 2, role: 'user', text: '방금 질문', sources: [] }
  const list = insertHistory([greeting, asked], historyMessages(page.entries, new Set(), counter()))
  assert.deepEqual(
    list.map((m) => m.text),
    ['안내', '질문 7', '질문 7 답', '질문 9', '질문 9 답', '방금 질문'],
  )
  assert.deepEqual(
    list.slice(1, 5).map((m) => m.jobId),
    [7, 7, 9, 9],
  )
})

test('이미 보이는 작업과 겹친 항목은 다시 넣지 않는다', () => {
  const page = parseHistory(body([9, 9, 7]))
  const added = historyMessages(page.entries, new Set([9]), counter())
  assert.deepEqual(
    added.map((m) => m.jobId),
    [7, 7],
  )
})

test('형식이 맞지 않는 항목은 건너뛰고, 더 보기의 기준 번호에는 센다', () => {
  const page = parseHistory({
    items: [
      item(8),
      null,
      { jobId: 'x', result: result('a') },
      { jobId: 6, result: null },
      { jobId: 5, result: { ...result('a'), sources: [{ label: 'a', text: 'b', to: '/admin' }] } },
      { jobId: 4, result: { ...result('a'), question: undefined } },
    ],
    hasMore: true,
    latestJobId: 8,
  })
  assert.deepEqual(
    page.entries.map((e) => e.jobId),
    [8],
  )
  assert.equal(page.oldestId, 4)
  for (const value of [null, {}, { items: 'a' }]) assert.equal(parseHistory(value), null)
})

test('지난 거절 답도 바로가기로 표시한다', () => {
  const page = parseHistory({
    items: [{ jobId: 3, result: result('날씨', 'OUT_OF_SCOPE') }],
    hasMore: false,
    latestJobId: 3,
  })
  assert.equal(page.entries[0].reply.isGuide, true)
})

test('구분선은 시작점까지의 마지막 말풍선 아래에 한 번만 있다', () => {
  const list = [greeting, { id: 2, jobId: 4 }, { id: 3, jobId: 5 }, { id: 4, jobId: 8 }, { id: 5 }]
  assert.equal(dividerAfter(list, 5), 3)
  assert.equal(dividerAfter(list, 8), 4)
  assert.equal(dividerAfter(list, 3), null)
  assert.equal(dividerAfter(list, null), null)
})

test('이어 묻는 질문의 시작점은 화면에 보이는 이번 대화의 첫 작업 바로 앞이다', () => {
  const list = [{ id: 1 }, { id: 2, jobId: 5 }, { id: 3, jobId: 5 }, { id: 4, jobId: 8 }, { id: 5 }]
  assert.equal(contextStart(list, null), 4)
  assert.equal(contextStart(list, 5), 7) // '새 대화' 앞의 대화는 더 보기로 보여도 세지 않는다
  assert.equal(contextStart(list, 8), undefined)
  assert.equal(contextStart([{ id: 1 }], null), undefined)
  assert.equal(contextStart([{ id: 1 }, { id: 2, jobId: 1 }], null), 0)
})

test('새 대화 시작점은 계정별로 저장하고 양의 정수만 읽는다', () => {
  const { data, open } = memoryStorage()
  writeStart(2, 41, open)
  assert.equal(data.get('fitroute:assistant-start:2'), '41')
  assert.equal(readStart(2, open), 41)
  assert.equal(readStart(3, open), null)
  for (const raw of ['', '0', '-1', '1.5', '1e3', 'abc', ' 3', '9007199254740993']) {
    assert.equal(readStart(2, memoryStorage({ [startKey(2)]: raw }).open), null, raw)
  }
})

test('저장소를 못 써도 던지지 않는다', () => {
  const broken = () => {
    throw new Error('SecurityError')
  }
  assert.equal(readStart(1, broken), null)
  assert.doesNotThrow(() => writeStart(1, 3, broken))
})

// ---- 불러오기 흐름. 노드에는 localStorage 가 없어 '저장소를 못 쓰는 브라우저'와 같다. ----

function setup() {
  const calls = []
  const shown = []
  const history = useAssistantHistory({
    request: (params) => new Promise((resolve, reject) => calls.push({ params, resolve, reject })),
    show: (entries) => shown.push(...entries.map((e) => e.jobId)),
  })
  return { history, calls, shown }
}

test('처음 한 번만 최근 10개를 불러오고, 더 보기는 받은 것 중 가장 오래된 번호부터다', async () => {
  const { history, calls, shown } = setup()
  history.reset(1)
  const first = history.loadFirst()
  void history.loadFirst()
  assert.equal(calls.length, 1)
  assert.deepEqual(calls[0].params, { size: 10, afterId: undefined })
  calls[0].resolve(body([12, 11], { hasMore: true }))
  await first
  assert.deepEqual(shown, [11, 12])
  void history.loadMore()
  void history.loadMore() // 불러오는 중에 또 눌러도 한 번만
  assert.equal(calls.length, 2)
  assert.deepEqual(calls[1].params, { size: 10, beforeId: 11 })
})

test('실패하면 같은 조건으로 다시 시도한다', async () => {
  const { history, calls, shown } = setup()
  history.reset(1)
  const first = history.loadFirst()
  calls[0].reject(new Error('500'))
  await first
  assert.equal(history.status.value, 'failed')
  const again = history.retry()
  assert.deepEqual(calls[1].params, calls[0].params)
  calls[1].resolve(body([3]))
  await again
  assert.equal(history.status.value, 'idle')
  assert.deepEqual(shown, [3])
})

test('계정 전환·알림으로 열기·새 대화 뒤에 온 응답은 버린다', async () => {
  for (const change of [
    (h) => h.reset(2),
    (h) => h.reset(null),
    (h) => void h.focusJob(5),
    (h) => h.startOver(),
  ]) {
    const { history, calls, shown } = setup()
    history.reset(1)
    const first = history.loadFirst()
    change(history)
    calls[0].resolve(body([9], { hasMore: true }))
    await first
    assert.deepEqual(shown, [])
  }
})

test('계정이 바뀌면 커서·버튼·시작점이 모두 지워진다', async () => {
  const { history, calls } = setup()
  history.reset(1)
  const first = history.loadFirst()
  calls[0].resolve(body([30], { hasMore: true }))
  await first
  history.startOver()
  assert.equal(history.start.value, 30)
  history.reset(2)
  assert.deepEqual(
    [history.start.value, history.hasMore.value, history.status.value],
    [null, false, 'idle'],
  )
  void history.loadFirst()
  assert.deepEqual(calls[1].params, { size: 10, afterId: undefined })
})

test('새 대화 뒤의 더 보기는 시작점까지의 옛 대화를 부른다', async () => {
  const { history, calls } = setup()
  history.reset(1)
  history.note(21)
  history.startOver()
  assert.equal(history.hasMore.value, true)
  await history.loadFirst() // 새 대화 뒤에는 자동으로 부르지 않는다
  assert.equal(calls.length, 0)
  void history.loadMore()
  assert.deepEqual(calls[0].params, { size: 10, beforeId: 22 })
})

test('알림으로 연 뒤에는 그 작업보다 오래된 것을 부르고, 가장 최근 번호를 새 대화에 쓴다', async () => {
  const { history, calls, shown } = setup()
  history.reset(1)
  const focus = history.focusJob(5)
  assert.deepEqual(calls[0].params, { size: 1 })
  calls[0].resolve(body([14]))
  await focus
  assert.deepEqual(shown, [])
  void history.loadMore()
  assert.deepEqual(calls[1].params, { size: 10, beforeId: 5 })
  history.startOver()
  assert.equal(history.start.value, 14)
})

test('mock 서버도 같은 규칙으로 나눠 준다', () => {
  const jobs = Array.from({ length: 12 }, (_, i) => ({
    id: i + 1,
    status: 'SUCCEEDED',
    result: result(`q${i + 1}`),
  }))
  jobs.push({ id: 13, status: 'RUNNING' })
  const first = assistantHistory(jobs, { size: 10 })
  assert.deepEqual([first.items[0].jobId, first.items.at(-1).jobId], [12, 3])
  assert.deepEqual([first.hasMore, first.latestJobId], [true, 13])
  const older = assistantHistory(jobs, { size: 10, beforeId: 3 })
  assert.deepEqual([older.items.length, older.hasMore], [2, false])
  const after = assistantHistory(jobs, { size: 10, afterId: 12 })
  assert.deepEqual([after.items.length, after.hasMore], [0, true])
  assert.deepEqual(assistantHistory([], { size: 10 }), {
    items: [],
    hasMore: false,
    latestJobId: null,
  })
})
