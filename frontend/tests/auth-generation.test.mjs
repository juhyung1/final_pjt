import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequestGuard } from '../src/features/notification/requestGuard.ts'

// stores/auth.ts 의 fetchMe 와 같은 순서(번호 받기 -> /me 응답 -> 현재 번호일 때만 user 쓰기)를 흉내 낸다.
function setup() {
  const guard = createRequestGuard()
  const store = { user: 'A' }
  const fetchMe = (response) => {
    const generation = guard.current()
    return response.then((data) => {
      if (guard.isCurrent(generation)) store.user = data
      return store.user
    })
  }
  const logout = () => {
    guard.invalidate()
    store.user = null
  }
  const login = (name) => {
    guard.invalidate()
    store.user = name
  }
  return { store, fetchMe, logout, login }
}

test('로그아웃 뒤에 늦게 온 /me 응답은 user 를 되살리지 못한다', async () => {
  const { store, fetchMe, logout } = setup()
  let resolve
  const pending = fetchMe(new Promise((r) => (resolve = r)))
  logout()
  resolve('A')
  assert.equal(await pending, null)
  assert.equal(store.user, null)
})

test('다른 계정으로 로그인한 뒤 늦게 온 응답은 새 계정을 덮지 않는다', async () => {
  const { store, fetchMe, login } = setup()
  let resolve
  const pending = fetchMe(new Promise((r) => (resolve = r)))
  login('B')
  resolve('A')
  await pending
  assert.equal(store.user, 'B')
})

test('인증이 바뀌지 않았으면 응답을 그대로 반영한다', async () => {
  const { store, fetchMe } = setup()
  await fetchMe(Promise.resolve('A2'))
  assert.equal(store.user, 'A2')
})
