import assert from 'node:assert/strict'
import test from 'node:test'
import {
  MOCK_GITHUB_LOGIN,
  createGithubConnectionStore,
} from '../src/api/mock/githubConnectionStore.js'

// GitHub 연결 mock 이 서버(GithubConnectionController·GithubOAuthService)와 같은 규칙으로 답하는지 본다.
// 사용자: 2(나) · 3(다른 회원).

const ME = 2
const OTHER = 3
const FIXED = new Date(2026, 11, 5, 12, 33, 9)

function makeStore() {
  const store = createGithubConnectionStore({ now: () => FIXED })
  const call = (userId, method, url) => store.handle({ method, url, userId })
  return {
    status: (userId) => call(userId, 'get', '/github/connection'),
    start: (userId) => call(userId, 'post', '/github/connection/start'),
    disconnect: (userId) => call(userId, 'delete', '/github/connection'),
    call,
  }
}

test('처음에는 연결 안 됨이고 login·connectedAt 키가 없다', () => {
  const { status } = makeStore()
  const res = status(ME)
  assert.equal(res.status, 200)
  assert.deepEqual(res.data, { configured: true, connected: false })
})

test('연결을 시작하면 모의 계정으로 연결되고 승인 뒤 주소를 돌려준다', () => {
  const { start, status } = makeStore()
  const res = start(ME)
  assert.equal(res.status, 200)
  assert.deepEqual(res.data, { authorizeUrl: '/github?result=connected' })
  assert.deepEqual(status(ME).data, {
    configured: true,
    connected: true,
    login: MOCK_GITHUB_LOGIN,
    connectedAt: '2026-12-05T12:33:09',
  })
})

test('이미 연결돼 있으면 시작은 409 GITHUB_ALREADY_CONNECTED 이고 연결은 그대로다', () => {
  const { start, status } = makeStore()
  start(ME)
  const again = start(ME)
  assert.equal(again.status, 409)
  assert.equal(again.data.code, 'GITHUB_ALREADY_CONNECTED')
  assert.equal(status(ME).data.connected, true)
})

test('해제하면 204 이고 연결 안 됨으로 돌아가며, 연결이 없어도 204 다', () => {
  const { start, status, disconnect } = makeStore()
  assert.equal(disconnect(ME).status, 204, '연결이 없어도')
  start(ME)
  const res = disconnect(ME)
  assert.equal(res.status, 204)
  assert.equal(res.data, null)
  assert.deepEqual(status(ME).data, { configured: true, connected: false })
  assert.equal(disconnect(ME).status, 204, '두 번째도')
})

test('해제한 뒤에는 다시 연결할 수 있다', () => {
  const { start, disconnect, status } = makeStore()
  start(ME)
  disconnect(ME)
  assert.equal(start(ME).status, 200)
  assert.equal(status(ME).data.connected, true)
})

test('회원마다 따로 가진다', () => {
  const { start, status, disconnect } = makeStore()
  start(ME)
  assert.equal(status(OTHER).data.connected, false)
  assert.equal(start(OTHER).status, 200)
  disconnect(OTHER)
  assert.equal(status(ME).data.connected, true)
})

test('로그인하지 않으면 모든 요청이 401 이다', () => {
  const { call } = makeStore()
  for (const [method, url] of [
    ['get', '/github/connection'],
    ['post', '/github/connection/start'],
    ['delete', '/github/connection'],
  ]) {
    for (const userId of [null, undefined]) {
      const res = call(userId, method, url)
      assert.equal(res.status, 401, `${method} ${url}`)
      assert.equal(res.data.code, 'UNAUTHORIZED')
    }
  }
})

test('이 기능의 요청이 아니거나 메서드가 맞지 않으면 null 이다', () => {
  const { call } = makeStore()
  assert.equal(call(ME, 'get', '/github/links'), null)
  assert.equal(call(ME, 'get', '/github/connection/start'), null)
  assert.equal(call(ME, 'post', '/github/connection'), null)
  assert.equal(call(ME, 'patch', '/github/connection'), null)
  assert.equal(call(ME, 'delete', '/github/connection/start'), null)
  assert.equal(
    call(null, 'put', '/github/connection'),
    null,
    '맞지 않는 메서드는 로그인 여부와 상관없이 null',
  )
})

test('시각은 시간대 없는 yyyy-MM-ddTHH:mm:ss 이다', () => {
  const { start, status } = makeStore()
  start(ME)
  assert.match(status(ME).data.connectedAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/)
})
