import assert from 'node:assert/strict'
import test from 'node:test'
import {
  appendArrival,
  applyMarkAllRead,
  planReconcile,
  appendPage,
  decideRefreshCount,
  pageHasMore,
  hasStaleUnreadRows,
  mergeStreamedArrivals,
} from '../src/features/notification/notificationMerge.ts'

const n = (id, readAt = null) => ({ id, type: 'COMMENT', readAt })

// 지연된 응답 재현: refresh 시작(startSeq=0) -> SSE 로 id 9 도착(seq 1) -> 옛 쪽 응답(9 없음)
test('refresh 중 실시간으로 온 알림이 옛 응답에 덮이지 않는다', () => {
  const log = appendArrival([], { seq: 1, id: 9 })
  const current = [n(9), n(2), n(1)]
  const merged = mergeStreamedArrivals([n(2), n(1)], log, 0, current)
  assert.deepEqual(merged.map((x) => x.id), [9, 2, 1])
})

test('응답에 이미 있으면 중복 없이 서버 값을 쓴다', () => {
  const log = appendArrival([], { seq: 1, id: 9 })
  const merged = mergeStreamedArrivals([n(9, 'T'), n(2)], log, 0, [n(9), n(2)])
  assert.deepEqual(merged.map((x) => x.id), [9, 2])
  assert.equal(merged[0].readAt, 'T')
})

test('refresh 시작 전에 온 알림은 합치지 않는다', () => {
  const log = appendArrival([], { seq: 1, id: 9 })
  const merged = mergeStreamedArrivals([n(2)], log, 1, [n(9), n(2)])
  assert.deepEqual(merged.map((x) => x.id), [2])
})

test('여러 건은 최신이 위로, 그사이 읽음 처리한 값을 쓴다', () => {
  let log = appendArrival([], { seq: 1, id: 8 })
  log = appendArrival(log, { seq: 2, id: 9 })
  const merged = mergeStreamedArrivals([n(1)], log, 0, [n(9), n(8, 'T'), n(1)])
  assert.deepEqual(merged.map((x) => x.id), [9, 8, 1])
  assert.equal(merged[1].readAt, 'T')
})

test('현재 목록에 없는 알림(초기화됨)은 건너뛰고 로그는 50건까지만 남는다', () => {
  const merged = mergeStreamedArrivals([n(1)], [{ seq: 1, id: 5 }], 0, [n(1)])
  assert.deepEqual(merged.map((x) => x.id), [1])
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

test('수 이벤트가 새로고침 도중 왔으면 이벤트 값이 이기고, 없으면 REST 값을 쓴다', () => {
  assert.equal(decideRefreshCount(0, 1, true), 1)
  assert.equal(decideRefreshCount(3, 0, false), 3)
  assert.equal(decideRefreshCount(0, 0, false), 0) // 행으로 추측해 올리지 않는다
  assert.equal(decideRefreshCount(5, 0, true), 0) // 다른 탭이 읽어 이벤트가 0 이면 0 유지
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

// 서버 응답 하나만 보고 판단한다(PAGE=7, total=15 -> 쪽 0,1 은 더 있음, 쪽 2 는 마지막).
test('pageHasMore: 중간 쪽·마지막 쪽·빈 쪽', () => {
  assert.equal(pageHasMore(0, 7, 15), true)
  assert.equal(pageHasMore(1, 7, 15), true)
  assert.equal(pageHasMore(2, 7, 15), false)
  assert.equal(pageHasMore(1, 7, 14), false) // 딱 맞는 마지막 쪽
  assert.equal(pageHasMore(0, 7, 0), false) // 빈 쪽
  assert.equal(pageHasMore(3, 7, 15), false) // 범위를 넘은 쪽
})

test('appendPage: 쪽이 밀려 겹친 행은 id 로 거르고 새 행만 뒤에 붙인다', () => {
  const next = appendPage([n(9), n(8), n(7)], [n(7), n(6), n(5)])
  assert.deepEqual(next.map((x) => x.id), [9, 8, 7, 6, 5])
  assert.deepEqual(appendPage([n(1)], [n(1)]).map((x) => x.id), [1]) // 새 행 0건
  assert.deepEqual(appendPage([n(1)], []).map((x) => x.id), [1])
})
