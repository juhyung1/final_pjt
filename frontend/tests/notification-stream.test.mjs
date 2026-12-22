import assert from 'node:assert/strict'
import test from 'node:test'
import {
  openNotificationStream,
  parseNotification,
  parseUnreadCount,
} from '../src/features/notification/notificationStream.ts'

class FakeSource {
  constructor(url) {
    this.url = url
    this.readyState = 0
    this.closed = false
    this.listeners = {}
  }
  addEventListener(type, fn) {
    ;(this.listeners[type] ??= []).push(fn)
  }
  close() {
    this.closed = true
    this.readyState = 2
  }
  emit(type, data) {
    for (const fn of this.listeners[type] ?? []) fn({ data })
  }
}

function setup(options = {}) {
  const sources = []
  const timers = []
  const log = { notes: [], counts: [], reconnected: 0, connected: 0 }
  const close = openNotificationStream(
    {
      onNotification: (n) => log.notes.push(n),
      onUnreadCount: (c) => log.counts.push(c),
      onConnected: () => (log.connected += 1),
      onReconnected: () => (log.reconnected += 1),
    },
    {
      url: '/api/notifications/stream',
      createSource: (url) => {
        const s = new FakeSource(url)
        sources.push(s)
        return s
      },
      setTimer: (fn, ms) => {
        timers.push({ fn, ms })
        return timers.length
      },
      clearTimer: (id) => (timers[id - 1].cleared = true),
      ...options,
    },
  )
  return { sources, timers, log, close }
}

const note = { id: 3, type: 'MENTOR_REVOKED', message: '멘토 역할이 해제되었어요.' }

test('notification·unread-count 이벤트를 핸들러로 넘긴다', () => {
  const { sources, log } = setup()
  assert.equal(sources[0].url, '/api/notifications/stream')
  sources[0].emit('notification', JSON.stringify(note))
  sources[0].emit('unread-count', '{"count":4}')
  assert.deepEqual(log.notes, [note])
  assert.deepEqual(log.counts, [4])
})

test('모양이 틀린 데이터는 무시하고 연결은 유지한다', () => {
  const { sources, log } = setup()
  sources[0].emit('notification', 'not json')
  sources[0].emit('notification', '{"id":"x"}')
  sources[0].emit('unread-count', '{"count":-1}')
  assert.deepEqual(log.notes, [])
  assert.deepEqual(log.counts, [])
  assert.equal(sources[0].closed, false)
  assert.equal(parseNotification(undefined), null)
  assert.equal(parseUnreadCount('{"count":0}'), 0)
})

test('브라우저가 스스로 다시 붙는 중(CONNECTING)에는 새로 열지 않는다', () => {
  const { sources, timers } = setup()
  sources[0].readyState = 0
  sources[0].emit('error')
  assert.equal(timers.length, 0)
  assert.equal(sources.length, 1)
})

test('완전히 닫히면 간격을 늘려 가며 다시 열고, 다시 붙으면 onReconnected 를 부른다', () => {
  const { sources, timers, log } = setup()
  sources[0].readyState = 2
  sources[0].emit('error')
  assert.equal(timers[0].ms, 3000)
  timers[0].fn()
  assert.equal(sources.length, 2)
  sources[1].readyState = 2
  sources[1].emit('error')
  assert.equal(timers[1].ms, 6000)
  timers[1].fn()
  sources[2].emit('open')
  assert.equal(log.reconnected, 1)
  sources[2].emit('open')
  assert.equal(log.reconnected, 1)
})

test('bye 를 받으면 닫고 다시 붙지 않는다', () => {
  const { sources, timers } = setup()
  sources[0].emit('bye', '{"reason":"TOO_MANY_CONNECTIONS"}')
  assert.equal(sources[0].closed, true)
  sources[0].emit('error')
  assert.equal(timers.length, 0)
})

test('닫는 함수는 연결을 닫고 예약된 재연결도 취소한다', () => {
  const { sources, timers, close } = setup()
  sources[0].readyState = 2
  sources[0].emit('error')
  close()
  assert.equal(timers[0].cleared, true)
  assert.equal(sources[0].closed, true)
})

test('처음 열릴 때는 onConnected 만, 끊긴 뒤 다시 붙으면 onReconnected 만 부른다', () => {
  const { sources, timers, log } = setup()
  sources[0].emit('open')
  assert.equal(log.connected, 1)
  assert.equal(log.reconnected, 0)
  sources[0].emit('open')
  assert.equal(log.connected, 1)
  sources[0].readyState = 2
  sources[0].emit('error')
  timers[0].fn()
  sources[1].emit('open')
  assert.equal(log.connected, 1)
  assert.equal(log.reconnected, 1)
})

test('처음 연결 전에 오류가 나도 첫 연결은 onReconnected 로 한 번만 알린다', () => {
  const { sources, timers, log } = setup()
  sources[0].readyState = 2
  sources[0].emit('error')
  timers[0].fn()
  sources[1].emit('open')
  assert.equal(log.connected + log.reconnected, 1)
})
