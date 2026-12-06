import assert from 'node:assert/strict'
import test from 'node:test'
import {
  emptyLinkState,
  runAddLink,
  runLoadLinks,
  runRemoveLink,
} from '../src/api/githubLinkFlows.ts'

// S-08 "GitHub 근거" 카드의 겹친 요청 규칙을 직접 확인한다 (화면·네트워크 없이). 순서는 Promise 를 손으로 풀어 만든다.

function deferred() {
  let resolve
  let reject
  const promise = new Promise((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

const link = (id, name = `r${id}`) => ({
  id,
  kind: 'REPO',
  owner: 'octo',
  repo: name,
  number: null,
  url: `https://github.com/octo/${name}`,
})
const apiError = (status, code, message = '서버 문구') => ({ status, code, message })

async function loaded(items = []) {
  const state = emptyLinkState()
  await runLoadLinks(state, async () => items)
  return state
}

// ---- 불러오기 ----

test('불러오기: 처음엔 loading 이고 성공하면 목록이 차고 loading 이 꺼진다', async () => {
  const state = emptyLinkState()
  assert.equal(state.loading, true)
  await runLoadLinks(state, async () => [link(1), link(2)])
  assert.equal(state.loading, false)
  assert.deepEqual(
    state.items.map((i) => i.id),
    [1, 2],
  )
  assert.equal(state.loadError, null)
})

test('불러오기가 실패하면 오류를 두고 목록은 비우고 loading 은 꺼진다', async () => {
  const state = await loaded([link(1)])
  await runLoadLinks(state, async () => {
    throw apiError(500, 'UNKNOWN')
  })
  assert.equal(state.loadError.status, 500)
  assert.deepEqual(state.items, [])
  assert.equal(state.loading, false)
})

test('더 나중에 시작한 불러오기가 이기고 옛 응답은 버려진다(loading 도 새 것이 끈다)', async () => {
  const state = emptyLinkState()
  const first = deferred()
  const second = deferred()
  const a = runLoadLinks(state, () => first.promise)
  const b = runLoadLinks(state, () => second.promise)
  second.resolve([link(2)])
  await b
  assert.equal(state.loading, false)
  first.resolve([link(1)])
  await a
  assert.deepEqual(
    state.items.map((i) => i.id),
    [2],
  )
  assert.equal(state.loading, false)
})

test('조용한 불러오기는 스피너를 켜지 않고, 실패해도 지금 목록을 지우지 않는다', async () => {
  const state = await loaded([link(1)])
  const pending = deferred()
  const run = runLoadLinks(state, () => pending.promise, undefined, { quiet: true })
  assert.equal(state.loading, false)
  pending.reject(apiError(500, 'UNKNOWN'))
  await run
  assert.deepEqual(
    state.items.map((i) => i.id),
    [1],
  )
  assert.equal(state.loadError, null)
  assert.equal(state.loading, false)
})

test('붙이기·떼기가 진행 중이면 스피너를 켜는 불러오기는 시작하지 않는다', async () => {
  const state = await loaded([link(1)])
  const sending = deferred()
  const add = runAddLink(state, 'https://github.com/octo/new', { send: () => sending.promise })
  let fetched = 0
  await runLoadLinks(state, async () => {
    fetched++
    return []
  })
  assert.equal(fetched, 0)
  assert.equal(state.loading, false)
  sending.resolve(link(2, 'new'))
  await add
})

// ---- 붙이기 ----

test('붙이기 성공: 정규화한 주소를 보내고 응답의 링크를 목록 끝에 더하고 true', async () => {
  const state = await loaded([link(1)])
  let sent = null
  const ok = await runAddLink(state, '  HTTPS://github.com/octo/NEW.git/?x=1 ', {
    send: async (url) => {
      sent = url
      return link(2, 'NEW')
    },
  })
  assert.equal(ok, true)
  assert.equal(sent, 'https://github.com/octo/NEW', '입력 그대로가 아니라 정규화한 주소')
  assert.deepEqual(
    state.items.map((i) => i.id),
    [1, 2],
  )
  assert.equal(state.addError, '')
  assert.equal(state.adding, false)
})

test('붙이기 전 검사에서 걸리면 요청을 보내지 않고 문구를 둔다(형식·중복·가득 참·빈 값)', async () => {
  const full = await loaded(Array.from({ length: 10 }, (_, i) => link(i + 1)))
  let calls = 0
  const send = async () => {
    calls++
    return link(99)
  }
  for (const [text, message] of [
    ['', 'GitHub 주소를 입력해 주세요'],
    ['http://github.com/octo/x', 'GitHub 저장소 또는 PR 주소만 붙일 수 있어요'],
    ['https://github.com/OCTO/R3', '이미 붙인 링크예요'],
    ['https://github.com/octo/other', '링크는 10개까지예요'],
  ]) {
    assert.equal(await runAddLink(full, text, { send }), false)
    assert.equal(full.addError, message)
  }
  assert.equal(calls, 0)
  assert.equal(full.items.length, 10)
})

// 두 번째 호출이 막히지 않으면 아직 끝나지 않은 첫 요청을 기다리며 멈추므로, 멈춤이 아니라 실패로 보이게 시간 제한을 둔다
test(
  '붙이는 중에 또 눌러도 한 번만 보낸다(Enter 와 클릭이 겹쳐도)',
  { timeout: 3000 },
  async () => {
    const state = await loaded([])
    const sending = deferred()
    let calls = 0
    const send = () => {
      calls++
      return sending.promise
    }
    const first = runAddLink(state, 'https://github.com/octo/a', { send })
    assert.equal(state.adding, true)
    const second = await runAddLink(state, 'https://github.com/octo/b', { send })
    assert.equal(second, false)
    sending.resolve(link(1, 'a'))
    assert.equal(await first, true)
    assert.equal(calls, 1)
    assert.equal(state.items.length, 1)
  },
)

test('불러오는 중이거나 떼는 중에는 붙이지 않는다', async () => {
  const loading = emptyLinkState() // loading=true
  let calls = 0
  const send = async () => {
    calls++
    return link(1)
  }
  assert.equal(await runAddLink(loading, 'https://github.com/octo/a', { send }), false)
  const state = await loaded([link(1)])
  const removing = deferred()
  const removal = runRemoveLink(state, 1, { send: () => removing.promise })
  assert.equal(await runAddLink(state, 'https://github.com/octo/a', { send }), false)
  removing.resolve()
  await removal
  assert.equal(calls, 0)
})

test('서버가 중복·한도로 거절하면 문구를 두고 목록을 다시 받는다(우리 목록이 낡았다)', async () => {
  for (const code of ['ALREADY_LINKED', 'LINK_LIMIT']) {
    const state = await loaded([link(1)])
    let reloads = 0
    const ok = await runAddLink(state, 'https://github.com/octo/new', {
      send: async () => {
        throw apiError(409, code)
      },
      reload: () => {
        reloads++
      },
    })
    assert.equal(ok, false)
    assert.equal(reloads, 1, code)
    assert.equal(state.adding, false)
    assert.ok(state.addError.length > 0)
  }
})

test('그 밖의 서버 오류는 문구만 두고 다시 받지 않으며 코드 표에 없으면 서버 문구를 쓴다', async () => {
  const state = await loaded([link(1)])
  let reloads = 0
  await runAddLink(state, 'https://github.com/octo/new', {
    send: async () => {
      throw apiError(400, 'INVALID_GITHUB_URL')
    },
    reload: () => {
      reloads++
    },
  })
  assert.equal(state.addError, 'GitHub 저장소 또는 PR 주소만 붙일 수 있어요')
  await runAddLink(state, 'https://github.com/octo/new', {
    send: async () => {
      throw apiError(500, 'UNKNOWN', '서버가 아파요')
    },
    reload: () => {
      reloads++
    },
  })
  assert.equal(state.addError, '서버가 아파요')
  assert.equal(reloads, 0)
  assert.equal(state.items.length, 1)
})

test('붙이기 응답이 같은 링크 id 를 두 번 주어도 목록에는 한 번만 있다', async () => {
  const state = await loaded([link(1)])
  await runAddLink(state, 'https://github.com/octo/new', { send: async () => link(1, 'new') })
  assert.equal(state.items.length, 1)
})

test('조용한 불러오기가 날아가 있는 사이 붙이기가 끝나면 늦게 온 옛 목록이 새 링크를 지우지 못한다', async () => {
  const state = await loaded([link(1)])
  const reload = deferred()
  const stale = runLoadLinks(state, () => reload.promise, undefined, { quiet: true })
  await runAddLink(state, 'https://github.com/octo/new', { send: async () => link(2, 'new') })
  reload.resolve([link(1)]) // 붙이기 전에 보낸 요청의 응답
  await stale
  assert.deepEqual(
    state.items.map((i) => i.id),
    [1, 2],
  )
})

// ---- 떼기 ----

test('떼기 성공: 목록에서 빠지고 true, 진행 표시는 꺼진다', async () => {
  const state = await loaded([link(1), link(2)])
  const sending = deferred()
  const run = runRemoveLink(state, 1, { send: () => sending.promise })
  assert.equal(state.removingId, 1)
  sending.resolve()
  assert.equal(await run, true)
  assert.deepEqual(
    state.items.map((i) => i.id),
    [2],
  )
  assert.equal(state.removingId, null)
})

test('이미 없는 링크(404)를 떼면 오류 없이 목록에서만 지운다', async () => {
  const state = await loaded([link(1)])
  const ok = await runRemoveLink(state, 1, {
    send: async () => {
      throw apiError(404, 'GITHUB_LINK_NOT_FOUND')
    },
  })
  assert.equal(ok, true)
  assert.equal(state.removeError, '')
  assert.deepEqual(state.items, [])
})

test('떼기가 실패하면(404 가 아닌 오류) 링크는 그대로 두고 문구를 둔다', async () => {
  const state = await loaded([link(1)])
  const ok = await runRemoveLink(state, 1, {
    send: async () => {
      throw apiError(500, 'UNKNOWN', '서버가 아파요')
    },
  })
  assert.equal(ok, false)
  assert.equal(state.removeError, '서버가 아파요')
  assert.equal(state.items.length, 1)
  assert.equal(state.removingId, null)
})

test('떼는 중에 또 떼거나 붙이는 중에 떼도 한 번에 하나만 보낸다', async () => {
  const state = await loaded([link(1), link(2)])
  const sending = deferred()
  let calls = 0
  const send = () => {
    calls++
    return sending.promise
  }
  const first = runRemoveLink(state, 1, { send })
  assert.equal(await runRemoveLink(state, 2, { send }), false)
  sending.resolve()
  await first
  assert.equal(calls, 1)
  assert.deepEqual(
    state.items.map((i) => i.id),
    [2],
  )

  const adding = deferred()
  const add = runAddLink(state, 'https://github.com/octo/new', { send: () => adding.promise })
  assert.equal(await runRemoveLink(state, 2, { send }), false)
  adding.resolve(link(3, 'new'))
  await add
  assert.equal(calls, 1)
})

test('조용한 불러오기가 날아가 있는 사이 뗀 링크는 늦게 온 옛 목록으로 되살아나지 않는다', async () => {
  const state = await loaded([link(1), link(2)])
  const reload = deferred()
  const stale = runLoadLinks(state, () => reload.promise, undefined, { quiet: true })
  await runRemoveLink(state, 1, { send: async () => {} })
  reload.resolve([link(1), link(2)])
  await stale
  assert.deepEqual(
    state.items.map((i) => i.id),
    [2],
  )
})

test('붙이기 문구와 떼기 문구는 섞이지 않고, 다음 떼기를 시작하면 이전 떼기 오류가 지워진다', async () => {
  const state = await loaded([link(1)])
  await runRemoveLink(state, 1, {
    send: async () => {
      throw apiError(500, 'UNKNOWN', '떼기 실패')
    },
  })
  assert.equal(state.removeError, '떼기 실패')
  assert.equal(state.addError, '')
  await runAddLink(state, 'nope', { send: async () => link(5) })
  assert.equal(state.addError, 'GitHub 저장소 또는 PR 주소만 붙일 수 있어요')
  // 다음 떼기를 시작하면 이전 떼기 오류는 지워진다
  await runRemoveLink(state, 1, { send: async () => {} })
  assert.equal(state.removeError, '')
})
