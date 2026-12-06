import assert from 'node:assert/strict'
import test from 'node:test'
import { setImmediate as tick } from 'node:timers/promises'
import { effectScope } from 'vue'
import { useRefetchOnVisible } from '../src/composables/useRefetchOnVisible.ts'

// document 대신 쓰는 가짜. 탭 전환은 show()/hide() 로 흉내 낸다.
function fakeDocument() {
  const listeners = new Set()
  return {
    visibilityState: 'visible',
    addEventListener: (_type, fn) => listeners.add(fn),
    removeEventListener: (_type, fn) => listeners.delete(fn),
    listenerCount: () => listeners.size,
    show() {
      this.visibilityState = 'visible'
      for (const fn of listeners) fn()
    },
    hide() {
      this.visibilityState = 'hidden'
      for (const fn of listeners) fn()
    },
  }
}

// 요청이 끝나는 시점을 테스트가 정한다.
function setup(extra = {}) {
  const doc = fakeDocument()
  const clock = { t: 1_000_000 }
  const calls = { n: 0 }
  const pending = []
  const scope = effectScope()
  scope.run(() =>
    useRefetchOnVisible({
      refetch: () => {
        calls.n++
        return new Promise((resolve) => pending.push(resolve))
      },
      minIntervalMs: 15_000,
      now: () => clock.t,
      target: doc,
      ...extra,
    }),
  )
  const flush = async () => {
    while (pending.length) pending.shift()()
    await tick()
  }
  return { doc, clock, calls, scope, flush }
}

test('탭이 다시 보이면 다시 읽는다. 숨겨질 때는 읽지 않는다', async () => {
  const { doc, clock, calls, flush } = setup()
  clock.t += 20_000
  doc.hide()
  assert.equal(calls.n, 0)
  doc.show()
  assert.equal(calls.n, 1)
  await flush()
})

test('처음 읽은 직후나 15초 안에 또 보이면 건너뛰고, 지나면 다시 읽는다', async () => {
  const { doc, clock, calls, flush } = setup()
  doc.show() // 막 읽은 직후
  assert.equal(calls.n, 0)
  clock.t += 14_999
  doc.show()
  assert.equal(calls.n, 0)
  clock.t += 1
  doc.show()
  assert.equal(calls.n, 1)
  await flush()
  doc.show() // 방금 읽었다
  assert.equal(calls.n, 1)
  clock.t += 15_000
  doc.show()
  assert.equal(calls.n, 2)
  await flush()
})

test('요청이 끝나지 않았으면 시간이 지나도 또 부르지 않는다', async () => {
  const { doc, clock, calls, flush } = setup()
  clock.t += 20_000
  doc.show()
  clock.t += 20_000
  doc.show()
  assert.equal(calls.n, 1)
  await flush()
  clock.t += 20_000
  doc.show()
  assert.equal(calls.n, 2)
  await flush()
})

test('화면이 바쁘다고 하면(isBusy) 건너뛰고 시간을 쓰지 않는다', async () => {
  const state = { busy: true }
  const { doc, clock, calls, flush } = setup({ isBusy: () => state.busy })
  clock.t += 20_000
  doc.show()
  assert.equal(calls.n, 0)
  state.busy = false
  doc.show()
  assert.equal(calls.n, 1)
  await flush()
})

test('요청이 실패해도 던지지 않고 다음에 다시 시도한다', async () => {
  const doc = fakeDocument()
  const clock = { t: 0 }
  const calls = { n: 0 }
  const scope = effectScope()
  scope.run(() =>
    useRefetchOnVisible({
      refetch: () => {
        calls.n++
        return Promise.reject(new Error('network'))
      },
      now: () => clock.t,
      target: doc,
    }),
  )
  clock.t += 20_000
  doc.show()
  await tick()
  clock.t += 20_000
  doc.show()
  assert.equal(calls.n, 2)
})

test('범위가 끝나면 리스너를 떼고 더는 읽지 않는다', () => {
  const { doc, clock, calls, scope } = setup()
  assert.equal(doc.listenerCount(), 1)
  scope.stop()
  assert.equal(doc.listenerCount(), 0)
  clock.t += 20_000
  doc.show()
  assert.equal(calls.n, 0)
})
