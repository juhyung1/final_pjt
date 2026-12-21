import assert from 'node:assert/strict'
import test from 'node:test'
import {
  appendArrival,
  applyMarkAllRead,
  planReconcile,
  countStreamedUnread,
  hasStaleUnreadRows,
  mergeStreamedArrivals,
  reconcilePageTotal,
  resolveRefreshCount,
} from '../src/features/notification/notificationMerge.ts'

const n = (id, readAt = null) => ({ id, type: 'COMMENT', readAt })

// 지연된 응답 재현: refresh 시작(startSeq=0) -> SSE 로 id 9 도착(seq 1) -> 옛 쪽 응답(9 없음)
test('refresh 중 실시간으로 온 알림이 옛 응답에 덮이지 않는다', () => {
  const log = appendArrival([], { seq: 1, id: 9 })
  const current = [n(9), n(2), n(1)]
  const merged = mergeStreamedArrivals([n(2), n(1)], 2, log, 0, current)
  assert.deepEqual(merged.content.map((x) => x.id), [9, 2, 1])
  assert.equal(merged.total, 3)
})

test('응답에 이미 있으면 중복 없이 서버 값을 쓴다', () => {
  const log = appendArrival([], { seq: 1, id: 9 })
  const merged = mergeStreamedArrivals([n(9, 'T'), n(2)], 2, log, 0, [n(9), n(2)])
  assert.deepEqual(merged.content.map((x) => x.id), [9, 2])
  assert.equal(merged.content[0].readAt, 'T')
  assert.equal(merged.total, 2)
})

test('refresh 시작 전에 온 알림은 합치지 않는다', () => {
  const log = appendArrival([], { seq: 1, id: 9 })
  const merged = mergeStreamedArrivals([n(2)], 1, log, 1, [n(9), n(2)])
  assert.deepEqual(merged.content.map((x) => x.id), [2])
  assert.equal(merged.total, 1)
})

test('여러 건은 최신이 위로, 그사이 읽음 처리한 값을 쓴다', () => {
  let log = appendArrival([], { seq: 1, id: 8 })
  log = appendArrival(log, { seq: 2, id: 9 })
  const merged = mergeStreamedArrivals([n(1)], 1, log, 0, [n(9), n(8, 'T'), n(1)])
  assert.deepEqual(merged.content.map((x) => x.id), [9, 8, 1])
  assert.equal(merged.content[1].readAt, 'T')
  assert.equal(merged.total, 3)
})

test('현재 목록에 없는 알림(초기화됨)은 건너뛰고 로그는 50건까지만 남는다', () => {
  const merged = mergeStreamedArrivals([n(1)], 1, [{ seq: 1, id: 5 }], 0, [n(1)])
  assert.deepEqual(merged.content.map((x) => x.id), [1])
  let log = []
  for (let i = 1; i <= 60; i++) log = appendArrival(log, { seq: i, id: i })
  assert.equal(log.length, 50)
  assert.equal(log[0].id, 11)
})

test('다른 탭에서 읽어 count 가 줄면 캐시 목록이 낡았다고 알린다', () => {
  assert.equal(hasStaleUnreadRows([n(1), n(2)], 1), true)
  assert.equal(hasStaleUnreadRows([n(1), n(2)], 0), true)
})

test('count 가 같거나 크면(목록은 일부 쪽뿐) 낡았다고 보지 않는다', () => {
  assert.equal(hasStaleUnreadRows([n(1), n(2)], 2), false)
  assert.equal(hasStaleUnreadRows([n(1)], 30), false)
  assert.equal(hasStaleUnreadRows([n(1, 't'), n(2)], 1), false)
  assert.equal(hasStaleUnreadRows([], 0), false)
})

test('새로고침이 도는 사이 수 이벤트가 왔으면 낡은 REST 값으로 덮지 않는다', () => {
  assert.equal(resolveRefreshCount(0, 1, true, 0), 1)
  assert.equal(resolveRefreshCount(3, 3, false, 0), 3)
  assert.equal(resolveRefreshCount(0, 0, false, 0), 0)
})

test('도는 사이 온 안 읽은 알림 수보다 작아지지 않는다', () => {
  assert.equal(resolveRefreshCount(0, 0, false, 1), 1)
  assert.equal(resolveRefreshCount(5, 5, false, 1), 5)
})

test('countStreamedUnread 는 시작 뒤 온 안 읽은 알림만 센다', () => {
  const log = [{ seq: 1, id: 1 }, { seq: 2, id: 2 }, { seq: 3, id: 3 }, { seq: 4, id: 3 }]
  assert.equal(countStreamedUnread(log, 1, [n(1), n(2), n(3, 't')]), 1)
  assert.equal(countStreamedUnread(log, 1, [n(1), n(2), n(3)]), 2)
  assert.equal(countStreamedUnread(log, 4, [n(3)]), 0)
  assert.equal(countStreamedUnread([], 0, []), 0)
})

// 요청 시점 스냅샷의 행만 읽음으로 바꾼다. 요청 중 온 id 9 는 서버 재조정에 맡기고 건드리지 않는다.
test('모두 읽음은 요청 시점 행만 읽음으로 바꾸고 새로 온 알림은 그대로 둔다', () => {
  const items = [n(9), n(2), n(1, 'old')]
  const next = applyMarkAllRead(items, new Set([2, 1]), 'T')
  assert.deepEqual(next.map((x) => x.readAt), [null, 'T', 'old'])
  assert.equal(items[1].readAt, null)
})

test('모두 읽음은 빈 스냅샷이면 아무것도 바꾸지 않는다', () => {
  assert.deepEqual(applyMarkAllRead([n(9)], new Set(), 'T').map((x) => x.readAt), [null])
  assert.deepEqual(applyMarkAllRead([], new Set([1]), 'T'), [])
})

// 완료 뒤 서버 재조정은 한 번만: 도는 중이면 대기(끝난 뒤 한 번 더), 아니면 즉시 실행.
test('서버 재조정은 도는 중이면 대기하고 아니면 실행한다', () => {
  assert.equal(planReconcile(false), 'run')
  assert.equal(planReconcile(true), 'queue')
})

// 더 보기 응답이 도는 사이 실시간 알림 1건: 서버 total 15(옛 상태), 캐시 7+1건 -> total 16 이어야 "더 보기"가 남는다.
test('reconcilePageTotal: 더 보기 중 온 알림을 total 에 더한다', () => {
  const log = appendArrival([], { seq: 1, id: 99 })
  const page = [n(8), n(7)]
  assert.equal(reconcilePageTotal(15, page, log, 0), 16)
})

test('reconcilePageTotal: 새로고침 중 온 알림도 응답에 없으면 더한다', () => {
  let log = appendArrival([], { seq: 1, id: 98 })
  log = appendArrival(log, { seq: 2, id: 99 })
  assert.equal(reconcilePageTotal(10, [n(5)], log, 0), 12)
  assert.equal(reconcilePageTotal(10, [n(5)], log, 1), 11) // 요청 시작 뒤에 온 것만
})

test('reconcilePageTotal: 응답에 이미 들어 있으면 이중으로 세지 않는다', () => {
  const log = appendArrival([], { seq: 1, id: 99 })
  assert.equal(reconcilePageTotal(16, [n(99), n(8)], log, 0), 16)
})

test('reconcilePageTotal: 온 알림이 없거나 같은 id 가 반복돼도 안전하다', () => {
  assert.equal(reconcilePageTotal(15, [n(1)], [], 0), 15)
  const dup = [{ seq: 1, id: 9 }, { seq: 2, id: 9 }]
  assert.equal(reconcilePageTotal(15, [n(1)], dup, 0), 16)
})
