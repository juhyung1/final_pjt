import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  MAX_POLL_ERRORS,
  POLL_INTERVAL_MS,
  POLL_TIMEOUT_MS,
  startPolling,
} from '../src/utils/aiPolling.ts'

// 가짜 시계와 타이머: 예약만 기억해 두고 advance 로 시간을 흘려 보낸다.
function createHarness({ responses, current = () => true }) {
  let clock = 0
  let queued = null
  const calls = []
  const events = []
  const harness = {
    calls,
    events,
    cancel: () => (state.cancelled = true),
  }
  const state = { cancelled: false }
  const fetchJob = async () => {
    calls.push(clock)
    const next = responses.shift()
    if (typeof next === 'function') return next()
    if (next instanceof Error) throw next
    return next
  }
  startPolling({
    fetchJob,
    isCurrent: () => !state.cancelled && current(),
    onJob: (job) => {
      events.push(`job:${job}`)
      return job === 'DONE'
    },
    onTimeout: () => events.push('timeout'),
    onFailure: (e) => events.push(`failure:${e.message}`),
    now: () => clock,
    setTimer: (run, delay) => {
      queued = { run, at: clock + delay }
    },
  })
  // 다음 예약 시각까지 시계를 옮기고 그 tick 이 끝날 때까지 기다린다.
  harness.advance = async (ms) => {
    clock += ms
    if (queued && queued.at <= clock) {
      const { run } = queued
      queued = null
      await run()
    }
  }
  harness.hasTimer = () => queued !== null
  harness.setClock = (ms) => (clock = ms)
  return harness
}

test('설정 값: 2초 간격, 60초 제한, 오류 3번', () => {
  assert.equal(POLL_INTERVAL_MS, 2000)
  assert.equal(POLL_TIMEOUT_MS, 60000)
  assert.equal(MAX_POLL_ERRORS, 3)
})

test('첫 조회는 2초 뒤, 그 전에는 요청하지 않는다', async () => {
  const h = createHarness({ responses: ['RUNNING', 'DONE'] })
  await h.advance(1999)
  assert.deepEqual(h.calls, [])
  await h.advance(1)
  assert.deepEqual(h.calls, [2000])
})

test('끝날 때까지 2초마다 조회하고, 끝나면 더 예약하지 않는다', async () => {
  const h = createHarness({ responses: ['RUNNING', 'RUNNING', 'DONE'] })
  for (let i = 0; i < 3; i++) await h.advance(POLL_INTERVAL_MS)
  assert.deepEqual(h.calls, [2000, 4000, 6000])
  assert.deepEqual(h.events, ['job:RUNNING', 'job:RUNNING', 'job:DONE'])
  assert.equal(h.hasTimer(), false)
})

test('60초가 지난 뒤 첫 확인에서 조회 없이 timeout 으로 끝난다', async () => {
  const responses = Array.from({ length: 40 }, () => 'RUNNING')
  const h = createHarness({ responses })
  // 2초 간격으로 58초까지: 조회 29번, 아직 timeout 아님
  for (let i = 0; i < 29; i++) await h.advance(POLL_INTERVAL_MS)
  assert.equal(h.calls.length, 29)
  assert.equal(h.events.includes('timeout'), false)
  // 60초 시점의 tick 은 요청하지 않고 timeout 을 알린다
  await h.advance(POLL_INTERVAL_MS)
  assert.equal(h.calls.length, 29)
  assert.equal(h.events.at(-1), 'timeout')
  assert.equal(h.hasTimer(), false)
})

test('cancel 하면 예약된 tick 이 와도 요청하지 않는다', async () => {
  const h = createHarness({ responses: ['RUNNING', 'RUNNING'] })
  await h.advance(POLL_INTERVAL_MS)
  assert.equal(h.calls.length, 1)
  h.cancel()
  await h.advance(POLL_INTERVAL_MS)
  await h.advance(POLL_INTERVAL_MS)
  assert.equal(h.calls.length, 1)
  assert.equal(h.hasTimer(), false)
})

test('cancel 전에 보낸 요청의 응답은 버리고 다음 조회도 예약하지 않는다', async () => {
  let release
  const pending = new Promise((resolve) => (release = resolve))
  const h = createHarness({ responses: [() => pending] })
  const tick = h.advance(POLL_INTERVAL_MS) // 요청이 가는 중
  assert.equal(h.calls.length, 1)
  h.cancel()
  release('DONE')
  await tick
  assert.deepEqual(h.events, [])
  assert.equal(h.hasTimer(), false)
})

test('cancel 전에 보낸 요청이 실패해도 오류로 세지 않고 조용히 끝난다', async () => {
  let fail
  const pending = new Promise((_, reject) => (fail = reject))
  const h = createHarness({ responses: [() => pending] })
  const tick = h.advance(POLL_INTERVAL_MS)
  h.cancel()
  fail(new Error('aborted'))
  await tick
  assert.deepEqual(h.events, [])
  assert.equal(h.hasTimer(), false)
})

test('isCurrent 가 false 로 바뀌면(재시작·화면 이탈) 같은 방식으로 멈춘다', async () => {
  let token = 1
  const h = createHarness({ responses: ['RUNNING'], current: () => token === 1 })
  token = 2
  await h.advance(POLL_INTERVAL_MS)
  assert.equal(h.calls.length, 0)
})

test('조회 오류가 3번 이어지면 failure, 그 전까지는 계속 시도한다', async () => {
  const h = createHarness({
    responses: [new Error('e1'), new Error('e2'), new Error('e3'), 'RUNNING'],
  })
  await h.advance(POLL_INTERVAL_MS)
  await h.advance(POLL_INTERVAL_MS)
  assert.deepEqual(h.events, [])
  assert.equal(h.hasTimer(), true)
  await h.advance(POLL_INTERVAL_MS)
  assert.deepEqual(h.events, ['failure:e3'])
  assert.equal(h.hasTimer(), false)
})

test('성공 응답을 받으면 오류 횟수가 0으로 돌아간다', async () => {
  const h = createHarness({
    responses: [
      new Error('a'),
      new Error('b'),
      'RUNNING', // 여기서 리셋
      new Error('c'),
      new Error('d'),
      'DONE',
    ],
  })
  for (let i = 0; i < 6; i++) await h.advance(POLL_INTERVAL_MS)
  assert.equal(h.events.some((e) => e.startsWith('failure')), false)
  assert.deepEqual(h.events, ['job:RUNNING', 'job:DONE'])
})

// useAiJob 은 `@/` 별칭과 vue 를 불러와 node 에서 직접 못 읽으므로, 연결 부분은 소스 문자열로 고정한다.
test('useAiJob.cancel 은 폴링을 무효화하고 idle 로 돌아가며, 폴링은 startPolling 을 쓴다', () => {
  const src = readFileSync(new URL('../src/composables/useAiJob.ts', import.meta.url), 'utf8')
  assert.match(src, /startPolling</)
  assert.match(src, /isCurrent: \(\) => token === runToken/)
  assert.match(src, /function clear\(\) \{\s+reset\(\)\s+jobId\.value = null\s+status\.value = 'idle'/)
  assert.match(src, /function cancel\(\) \{[^}]*clear\(\)\s+stoppedWaiting\.value = stopped/)
  assert.match(src, /function reset\(\) \{\s+clearTimer\(\)\s+runToken\+\+\s+controller\.abort\(\)/)
})

test('모든 AI 화면은 "그만 기다리기" 글 대신 중단(■) 버튼을 쓰고, 중단하면 서버 작업도 멈춘다', () => {
  const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8')
  const status = read('components/ai/AiStatus.vue')
  assert.match(status, /<AiStopButton v-if="view\.busy && cancelable"/)
  assert.doesNotMatch(status, /그만 기다리기|알림으로 알려/)
  assert.match(read('components/ai/AiStopButton.vue'), /aria-label="중단"/)
  assert.match(read('composables/useAiJob.ts'), /http\.post\(`\/ai-jobs\/\$\{id\}\/cancel`/)
})
