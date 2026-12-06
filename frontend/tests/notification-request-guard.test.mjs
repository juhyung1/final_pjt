import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequestGuard } from '../src/features/notification/requestGuard.ts'

// useNotifications 의 refresh 와 같은 순서(번호 받기 -> 응답 기다리기 -> 현재 번호인지 확인 -> 반영)를 흉내 낸다.
function setup() {
  const guard = createRequestGuard()
  const state = { items: ['A의 알림'], unreadCount: 3 }
  const reset = () => {
    guard.invalidate()
    state.items = []
    state.unreadCount = 0
  }
  const refresh = async (response) => {
    const generation = guard.current()
    const data = await response
    if (!guard.isCurrent(generation)) return false
    state.items = data.items
    state.unreadCount = data.unreadCount
    return true
  }
  return { guard, state, reset, refresh }
}

test('계정이 바뀌면 이전 계정의 알림과 안 읽은 수가 비워진다', () => {
  const { state, reset } = setup()
  reset()
  assert.deepEqual(state, { items: [], unreadCount: 0 })
})

test('이전 계정으로 보낸 요청의 응답은 계정이 바뀐 뒤에 와도 버려진다', async () => {
  const { state, reset, refresh } = setup()
  let arrive
  const pending = refresh(new Promise((resolve) => (arrive = resolve)))
  reset() // 응답이 오기 전에 로그아웃(또는 다른 계정 로그인)
  arrive({ items: ['A의 새 알림'], unreadCount: 9 })
  assert.equal(await pending, false)
  assert.deepEqual(state, { items: [], unreadCount: 0 })
})

test('계정이 바뀐 뒤에 보낸 요청의 응답은 반영된다', async () => {
  const { state, reset, refresh } = setup()
  reset()
  const applied = await refresh(Promise.resolve({ items: ['B의 알림'], unreadCount: 1 }))
  assert.equal(applied, true)
  assert.deepEqual(state, { items: ['B의 알림'], unreadCount: 1 })
})

test('같은 계정이면 요청이 겹쳐도 번호가 그대로라 응답을 반영한다', async () => {
  const { guard, state, refresh } = setup()
  const before = guard.current()
  assert.equal(await refresh(Promise.resolve({ items: ['A'], unreadCount: 1 })), true)
  assert.equal(guard.current(), before)
  assert.equal(state.unreadCount, 1)
})
