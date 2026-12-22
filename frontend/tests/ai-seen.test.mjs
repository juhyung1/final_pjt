import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  SEEN_RETRY_DELAYS_MS,
  isRetryableSeenError,
  sendSeenWithRetry,
} from '../src/utils/aiSeen.ts'

const src = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8')
const noWait = () => Promise.resolve()
const httpError = (status) => ({ response: { status } })

test('통신 오류(응답 없음)와 5xx 만 다시 보내고 4xx 는 다시 보내지 않는다', () => {
  assert.equal(isRetryableSeenError(new Error('network')), true)
  assert.equal(isRetryableSeenError(httpError(502)), true)
  assert.equal(isRetryableSeenError(httpError(404)), false) // 없는·남의 작업
  assert.equal(isRetryableSeenError(httpError(401)), false) // 로그아웃
  assert.equal(isRetryableSeenError(null), true)
})

test('첫 시도에 성공하면 한 번만 보낸다', async () => {
  let calls = 0
  const ok = await sendSeenWithRetry(async () => void calls++, noWait)
  assert.equal(ok, true)
  assert.equal(calls, 1)
})

test('읽음 요청이 실패하면 정해진 횟수까지 다시 보내고 끝내 실패해도 던지지 않는다', async () => {
  let calls = 0
  const waits = []
  const ok = await sendSeenWithRetry(
    async () => {
      calls++
      throw new Error('network')
    },
    async (ms) => void waits.push(ms),
  )
  assert.equal(ok, false)
  assert.equal(calls, 1 + SEEN_RETRY_DELAYS_MS.length)
  assert.deepEqual(waits, [...SEEN_RETRY_DELAYS_MS])
})

test('두 번째 시도에서 성공하면 거기서 멈춘다', async () => {
  let calls = 0
  const ok = await sendSeenWithRetry(async () => {
    calls++
    if (calls < 2) throw httpError(503)
  }, noWait)
  assert.equal(ok, true)
  assert.equal(calls, 2)
})

test('4xx 는 다시 보내지 않는다(남의 작업·없는 작업)', async () => {
  let calls = 0
  const ok = await sendSeenWithRetry(async () => {
    calls++
    throw httpError(404)
  }, noWait)
  assert.equal(ok, false)
  assert.equal(calls, 1)
})

test('로그아웃·다른 계정으로 바뀌면 더 보내지 않는다', async () => {
  let calls = 0
  let current = true
  const ok = await sendSeenWithRetry(
    async () => {
      calls++
      current = false // 첫 시도 도중 계정이 바뀜
      throw new Error('network')
    },
    noWait,
    () => current,
  )
  assert.equal(ok, false)
  assert.equal(calls, 1)
})

// ---- 연결 확인(Vue 화면은 node 에서 못 띄워 소스로 본다) ----

test('결과를 받은 화면만 읽음 신호를 보낸다: 서버가 알려 준 성공·실패, 통신 오류는 보내지 않는다', () => {
  const job = src('composables/useAiJob.ts')
  const apply = job.slice(job.indexOf('function applyJob'), job.indexOf('function isFinished'))
  // 서버 응답(SUCCEEDED·FAILED)에서만 신호를 보낸다
  assert.equal((apply.match(/onFinished\(job\.id, job\.finishedAt\)/g) ?? []).length, 2)
  // 따로 바꿔 끼우지 않은 화면은 모두 읽음 신호(announceAiJobSeen)를 보낸다
  assert.match(job, /const onFinished = options\.onFinished \?\? announceAiJobSeen/)
  // 통신 오류로 끝난 실패(fail)는 신호 없이 벨만 다시 읽는다
  const fail = apply.slice(apply.indexOf('function fail('))
  assert.doesNotMatch(fail, /announceAiJobSeen|onFinished/)
  assert.match(fail, /announceAiJobFinished\(\)/)
  // 그 작업의 id 로만 보낸다(다른 작업의 알림은 건드리지 않는다)
  assert.doesNotMatch(job, /markAllNotificationsRead|markNotificationRead/)
})

test('토스트는 안 읽은 새 AI 알림만 알린다: 읽음으로 저장된 알림은 건너뛰고 다른 작업은 알린다', () => {
  const notifications = src('features/notification/composables/useNotifications.ts')
  // 새 알림 판정은 notificationArrival.ts 가 맡는다(읽음으로 저장된 알림은 건너뛴다). AI 알림은 목록을 다시 읽어 확인한 뒤에 알린다.
  const arrival = src('features/notification/notificationArrival.ts')
  assert.match(arrival, /!item\.readAt|!knownIds\.has\(item\.id\) && !item\.readAt/)
  assert.match(arrival, /AI_JOB_SUCCEEDED/)
  assert.match(
    notifications,
    /findFreshArrival\(page\.content, knownIds, selfAnnounced\.jobId\(\)\)/,
  )
  assert.match(notifications, /isAiJobNotification\(item\)[\s\S]*refresh\(true\)/)
  // 신호를 보낸 뒤에 알림을 다시 읽는다(신호 전에 읽으면 방금 만든 알림이 안 읽음으로 보인다)
  const seen = notifications.slice(notifications.indexOf('export async function announceAiJobSeen'))
  assert.ok(seen.indexOf('sendSeenWithRetry') < seen.indexOf('refresh(true)'))
})

test('이전 방식(알림 목록을 읽어 화면이 직접 읽음 처리)은 되살리지 않았다', () => {
  const notifications = src('features/notification/composables/useNotifications.ts')
  assert.doesNotMatch(notifications, /unreadAiJobNotices|settleAiJobNotice|NOTICE_RETRY_MS/)
})
