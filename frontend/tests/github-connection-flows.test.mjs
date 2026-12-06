import assert from 'node:assert/strict'
import test from 'node:test'
import {
  canStartConnection,
  emptyConnectionState,
  runDisconnect,
  runLoadConnection,
  runStartConnection,
} from '../src/api/githubConnectionFlows.ts'
import { GITHUB_GENERIC_ERROR } from '../src/api/githubConnectionRules.ts'

// 연결 상태 불러오기·시작·해제가 겹칠 때의 규칙. 화면(.vue)과 네트워크 없이 순수 함수만 본다.

const off = { configured: true, connected: false, login: '', connectedAt: '' }
const on = { configured: true, connected: true, login: 'octo', connectedAt: '2026-12-05T12:33:10' }
const notReady = { configured: false, connected: false, login: '', connectedAt: '' }

function deferred() {
  let resolve
  let reject
  const promise = new Promise((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

const loaded = (connection) => {
  const state = emptyConnectionState()
  state.loading = false
  state.connection = connection
  return state
}

test('처음 상태는 불러오는 중이고 연결 정보가 없다', () => {
  const state = emptyConnectionState()
  assert.equal(state.loading, true)
  assert.equal(state.connection, null)
  assert.equal(state.starting, false)
  assert.equal(state.disconnecting, false)
  assert.equal(state.actionError, '')
})

test('불러오면 연결 정보를 두고 스피너를 끈다', async () => {
  const state = emptyConnectionState()
  await runLoadConnection(state, async () => on)
  assert.deepEqual(state.connection, on)
  assert.equal(state.loading, false)
  assert.equal(state.loadError, null)
})

test('불러오기 실패는 오류를 두고 연결 정보를 비운다', async () => {
  const state = loaded(on)
  await runLoadConnection(
    state,
    async () => {
      throw new Error('boom')
    },
    (e) => ({ code: 'X', message: e.message }),
  )
  assert.deepEqual(state.loadError, { code: 'X', message: 'boom' })
  assert.equal(state.connection, null)
  assert.equal(state.loading, false)
})

test('조용한 불러오기는 스피너를 켜지 않고, 실패해도 지금 화면을 지우지 않는다', async () => {
  const state = loaded(on)
  const gate = deferred()
  const running = runLoadConnection(
    state,
    () => gate.promise,
    (e) => e,
    { quiet: true },
  )
  assert.equal(state.loading, false)
  gate.reject(new Error('x'))
  await running
  assert.deepEqual(state.connection, on)
  assert.equal(state.loadError, null)
})

test('늦게 온 오래된 응답은 반영하지 않는다(번호표)', async () => {
  const state = emptyConnectionState()
  const slow = deferred()
  const first = runLoadConnection(state, () => slow.promise)
  const second = runLoadConnection(state, async () => on)
  await second
  slow.resolve(off)
  await first
  assert.deepEqual(state.connection, on, '나중에 보낸 응답이 이긴다')
  assert.equal(state.loading, false)
})

test('늦게 온 오래된 오류도 반영하지 않는다', async () => {
  const state = emptyConnectionState()
  const slow = deferred()
  const first = runLoadConnection(
    state,
    () => slow.promise,
    (e) => e,
  )
  await runLoadConnection(state, async () => on)
  slow.reject(new Error('late'))
  await first
  assert.deepEqual(state.connection, on)
  assert.equal(state.loadError, null)
  assert.equal(state.loading, false)
})

test('시작·해제 중에는 스피너 불러오기를 시작하지 않는다', async () => {
  for (const key of ['starting', 'disconnecting']) {
    const state = loaded(off)
    state[key] = true
    let called = 0
    await runLoadConnection(state, async () => {
      called += 1
      return on
    })
    assert.equal(called, 0, key)
    assert.deepEqual(state.connection, off)
  }
})

test('연결 시작 버튼: 상태를 받았고 키가 있고 연결 전이고 다른 동작이 없을 때만 누를 수 있다', () => {
  assert.equal(canStartConnection(emptyConnectionState()), false, '아직 불러오는 중')
  assert.equal(canStartConnection(loaded(off)), true)
  assert.equal(canStartConnection(loaded(on)), false, '이미 연결됨')
  assert.equal(canStartConnection(loaded(notReady)), false, '서버에 키가 없음')
  const busyStart = loaded(off)
  busyStart.starting = true
  assert.equal(canStartConnection(busyStart), false)
  const busyDisconnect = loaded(off)
  busyDisconnect.disconnecting = true
  assert.equal(canStartConnection(busyDisconnect), false)
})

test('시작: 승인 화면 주소로 브라우저 이동하고 starting 은 켠 채 둔다', async () => {
  const state = loaded(off)
  const moves = []
  const ok = await runStartConnection(state, {
    start: async () => 'https://github.com/login/oauth/authorize?client_id=x',
    navigate: (target) => moves.push(target),
  })
  assert.equal(ok, true)
  assert.deepEqual(moves, [
    { type: 'external', to: 'https://github.com/login/oauth/authorize?client_id=x' },
  ])
  assert.equal(state.starting, true, '페이지를 떠나는 동안 다시 누르지 못하게')
})

test('시작: 같은 사이트 경로(mock)는 화면 전환이고 starting 을 푼다', async () => {
  const state = loaded(off)
  const moves = []
  const ok = await runStartConnection(state, {
    start: async () => '/github?result=connected',
    navigate: (target) => moves.push(target),
  })
  assert.equal(ok, true)
  assert.deepEqual(moves, [{ type: 'route', to: '/github?result=connected' }])
  assert.equal(state.starting, false)
})

test('시작: 이동할 수 없는 주소는 이동하지 않고 오류 문구를 둔다', async () => {
  for (const url of ['javascript:alert(1)', '', null, 'http://github.com/x']) {
    const state = loaded(off)
    const moves = []
    const ok = await runStartConnection(state, {
      start: async () => url,
      navigate: (t) => moves.push(t),
    })
    assert.equal(ok, false, String(url))
    assert.deepEqual(moves, [])
    assert.equal(state.starting, false)
    assert.equal(state.actionError, GITHUB_GENERIC_ERROR)
  }
})

test('시작: 누를 수 없는 상태에서는 요청을 보내지 않는다', async () => {
  for (const connection of [on, notReady, null]) {
    const state = loaded(connection)
    let sent = 0
    const ok = await runStartConnection(state, {
      start: async () => {
        sent += 1
        return 'https://github.com/x'
      },
      navigate: () => {},
    })
    assert.equal(ok, false)
    assert.equal(sent, 0)
  }
})

test('시작: 연속으로 두 번 눌러도 요청은 한 번만 나간다', async () => {
  const state = loaded(off)
  const gate = deferred()
  let sent = 0
  const send = () => {
    sent += 1
    return gate.promise
  }
  const first = runStartConnection(state, { start: send, navigate: () => {} })
  const second = await runStartConnection(state, { start: send, navigate: () => {} })
  assert.equal(second, false)
  gate.resolve('https://github.com/x')
  assert.equal(await first, true)
  assert.equal(sent, 1)
})

test('시작: 서버가 키 없음이라고 하면 버튼을 막는다', async () => {
  const state = loaded(off)
  const ok = await runStartConnection(state, {
    start: async () => {
      throw { code: 'GITHUB_NOT_CONFIGURED' }
    },
    navigate: () => {},
  })
  assert.equal(ok, false)
  assert.equal(state.connection.configured, false)
  assert.equal(canStartConnection(state), false)
  assert.equal(state.starting, false)
  assert.match(state.actionError, /준비 중/)
})

test('시작: 서버가 이미 연결됨이라고 하면 상태를 다시 받는다', async () => {
  const state = loaded(off)
  let reloaded = 0
  const ok = await runStartConnection(state, {
    start: async () => {
      throw { code: 'GITHUB_ALREADY_CONNECTED' }
    },
    navigate: () => {},
    reload: () => {
      reloaded += 1
    },
  })
  assert.equal(ok, false)
  assert.equal(reloaded, 1)
  assert.equal(state.starting, false)
})

test('시작: 그 밖의 실패는 문구를 두고 버튼을 다시 누를 수 있게 한다', async () => {
  const state = loaded(off)
  const ok = await runStartConnection(state, {
    start: async () => {
      throw { code: 'NETWORK_ERROR' }
    },
    navigate: () => {},
  })
  assert.equal(ok, false)
  assert.match(state.actionError, /서버에 연결하지 못했어요/)
  assert.equal(canStartConnection(state), true)
})

test('해제: 성공하면 연결 안 됨으로 바꾸고 true 를 돌려준다', async () => {
  const state = loaded(on)
  let sent = 0
  const ok = await runDisconnect(state, {
    send: async () => {
      sent += 1
    },
  })
  assert.equal(ok, true)
  assert.equal(sent, 1)
  assert.deepEqual(state.connection, {
    configured: true,
    connected: false,
    login: '',
    connectedAt: '',
  })
  assert.equal(state.disconnecting, false)
})

test('해제: 실패하면 연결을 그대로 두고 문구를 둔다', async () => {
  const state = loaded(on)
  const ok = await runDisconnect(state, {
    send: async () => {
      throw { code: 'NETWORK_ERROR' }
    },
  })
  assert.equal(ok, false)
  assert.deepEqual(state.connection, on)
  assert.match(state.actionError, /서버에 연결하지 못했어요/)
  assert.equal(state.disconnecting, false)
})

test('해제: 해제 중이거나 불러오는 중이면 다시 보내지 않는다', async () => {
  const busy = loaded(on)
  busy.disconnecting = true
  const loading = emptyConnectionState()
  for (const state of [busy, loading]) {
    let sent = 0
    const ok = await runDisconnect(state, {
      send: async () => {
        sent += 1
      },
    })
    assert.equal(ok, false)
    assert.equal(sent, 0)
  }
})

test('해제 직전에 보낸 늦은 상태 응답이 해제 결과를 연결됨으로 되돌리지 못한다', async () => {
  const state = loaded(on)
  const slow = deferred()
  const stale = runLoadConnection(
    state,
    () => slow.promise,
    (e) => e,
    { quiet: true },
  )
  assert.equal(await runDisconnect(state, { send: async () => {} }), true)
  slow.resolve(on)
  await stale
  assert.equal(state.connection.connected, false)
})
