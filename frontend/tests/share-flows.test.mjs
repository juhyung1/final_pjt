import assert from 'node:assert/strict'
import test from 'node:test'
import {
  emptyCreateState,
  emptyListState,
  endCreateSession,
  runCreate,
  patchShareItem,
  runLoad,
  runLoadMore,
  runRefresh,
  startCreateSession,
} from '../src/api/shareFlows.ts'

// 응답 시점을 시험이 정하려고 쓰는 "나중에 풀 수 있는" 약속
function deferred() {
  let resolve
  let reject
  const promise = new Promise((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

// ---- S-10 공유 만들기 모달: 닫았다 다시 연 사이에 온 응답 ----

function newModal() {
  const state = emptyCreateState()
  const calls = { success: 0, fail: 0, discard: 0 }
  const handlers = {
    onSuccess: (result) => {
      calls.success += 1
      return { url: `https://app.test${result.sharePath}`, expiresAt: result.expiresAt }
    },
    onFail: (e) => {
      calls.fail += 1
      return `실패: ${e.message}`
    },
    onDiscard: () => {
      calls.discard += 1
    },
  }
  return { state, calls, handlers }
}
const created = (token) => ({ sharePath: `/shared/${token}`, expiresAt: '2026-12-11T10:00:00' })

test('같은 세션 안에서 응답이 오면 링크를 보이고 만드는 중을 끝낸다', async () => {
  const { state, calls, handlers } = newModal()
  startCreateSession(state)
  const pending = deferred()
  const run = runCreate(state, () => pending.promise, handlers)
  assert.equal(state.creating, true)
  pending.resolve(created('AAA'))
  await run
  assert.equal(state.creating, false)
  assert.equal(state.created.url, 'https://app.test/shared/AAA')
  assert.equal(calls.success, 1)
  assert.equal(calls.discard, 0)
})

test('응답을 기다리는 사이에 닫았다 다시 열면 옛 요청의 링크는 보이지 않는다', async () => {
  const { state, calls, handlers } = newModal()
  startCreateSession(state)
  const pending = deferred()
  const run = runCreate(state, () => pending.promise, handlers)
  endCreateSession(state) // 취소·Esc·배경 클릭
  startCreateSession(state) // 다시 열어 공개 범위 선택이 처음 값으로 돌아갔다
  assert.equal(state.creating, false)
  pending.resolve(created('OLD'))
  await run
  assert.equal(state.created, null, '옛 요청의 링크가 새 세션에 나타나면 안 된다')
  assert.equal(state.creating, false)
  assert.equal(state.error, '')
  assert.equal(calls.success, 0)
  assert.equal(calls.discard, 1, '서버에는 만들어졌으니 열린 개수는 다시 받아야 한다')
})

test('닫기 없이 다시 열어도(세션 시작만 되풀이) 옛 요청의 응답은 버려진다', async () => {
  const { state, calls, handlers } = newModal()
  startCreateSession(state)
  const pending = deferred()
  const run = runCreate(state, () => pending.promise, handlers)
  startCreateSession(state)
  pending.resolve(created('OLD'))
  await run
  assert.equal(state.created, null)
  assert.equal(calls.success, 0)
})

test('닫은 채로 옛 응답이 와도 링크가 남지 않는다 (토큰이 모달 밖에 남지 않는다)', async () => {
  const { state, calls, handlers } = newModal()
  startCreateSession(state)
  const pending = deferred()
  const run = runCreate(state, () => pending.promise, handlers)
  endCreateSession(state)
  pending.resolve(created('OLD'))
  await run
  assert.equal(state.created, null)
  assert.equal(calls.success, 0)
})

test('옛 요청의 실패 문구도 다시 연 모달에 나타나지 않는다', async () => {
  const { state, calls, handlers } = newModal()
  startCreateSession(state)
  const pending = deferred()
  const run = runCreate(state, () => pending.promise, handlers)
  endCreateSession(state)
  startCreateSession(state)
  pending.reject(new Error('옛 요청'))
  await run
  assert.equal(state.error, '')
  assert.equal(calls.fail, 0)
  assert.equal(state.creating, false)
})

test('다시 연 세션에서는 옛 요청이 아직 날아가 있어도 새로 만들 수 있고, 옛 응답이 나중에 와도 새 링크를 덮지 않는다', async () => {
  const { state, handlers } = newModal()
  startCreateSession(state)
  const first = deferred()
  const firstRun = runCreate(state, () => first.promise, handlers)
  endCreateSession(state)
  startCreateSession(state)

  const second = deferred()
  const secondRun = runCreate(state, () => second.promise, handlers)
  assert.equal(state.creating, true, '새 세션의 요청이 진행 중이다')
  second.resolve(created('NEW'))
  await secondRun
  assert.equal(state.created.url, 'https://app.test/shared/NEW')

  first.resolve(created('OLD')) // 옛 응답이 뒤늦게 온다
  await firstRun
  assert.equal(state.created.url, 'https://app.test/shared/NEW')
  assert.equal(state.creating, false)
})

test('옛 요청이 늦게 끝나도 새 세션의 만드는 중 표시를 끄지 않는다', async () => {
  const { state, handlers } = newModal()
  startCreateSession(state)
  const first = deferred()
  const firstRun = runCreate(state, () => first.promise, handlers)
  endCreateSession(state)
  startCreateSession(state)
  const second = deferred()
  const secondRun = runCreate(state, () => second.promise, handlers)
  first.resolve(created('OLD'))
  await firstRun
  assert.equal(state.creating, true, '새 요청은 아직 진행 중이다')
  second.resolve(created('NEW'))
  await secondRun
  assert.equal(state.creating, false)
})

test('만드는 중에 같은 세션에서 또 누르면 요청을 한 번만 보낸다', async () => {
  const { state, handlers } = newModal()
  startCreateSession(state)
  let sent = 0
  const pending = deferred()
  const send = () => {
    sent += 1
    return pending.promise
  }
  const run = runCreate(state, send, handlers)
  await runCreate(state, send, handlers)
  assert.equal(sent, 1)
  pending.resolve(created('AAA'))
  await run
})

test('세션이 그대로인 실패는 문구를 보이고 다시 누를 수 있다', async () => {
  const { state, calls, handlers } = newModal()
  startCreateSession(state)
  await runCreate(state, () => Promise.reject(new Error('한도')), handlers)
  assert.equal(state.error, '실패: 한도')
  assert.equal(state.creating, false)
  assert.equal(calls.fail, 1)
})

// ---- S-31 목록: 더 보기가 날아가 있는 사이의 전체 새로고침 ----

const page = (ids, total, openCount) => ({
  content: ids.map((id) => ({ id })),
  totalElements: total,
  openCount,
})
const ids = (state) => state.paging.items.map((item) => item.id)

test('처음 불러오면 첫 쪽이 들어가고 다음 쪽 번호는 1이다', async () => {
  const state = emptyListState()
  await runLoad(state, async () => page([1, 2], 60))
  assert.deepEqual(ids(state), [1, 2])
  assert.equal(state.paging.nextPage, 1)
  assert.equal(state.loading, false)
})

test('더 보기가 날아가 있는 사이 전체 새로고침이 끝나도 moreLoading 이 true 로 남지 않는다', async () => {
  const state = emptyListState()
  await runLoad(state, async () => page([1, 2], 60))

  const more = deferred()
  const moreRun = runLoadMore(state, () => more.promise)
  assert.equal(state.moreLoading, true)

  // 더 보기 응답 전에 회수·다시 만들기가 끝나 목록을 새로 불러온다
  await runLoad(state, async () => page([10, 11], 60))
  assert.equal(state.moreLoading, false, '새로고침이 더 보기 상태를 되돌려야 한다')

  more.resolve(page([3, 4], 60)) // 옛 쪽 응답이 뒤늦게 온다
  await moreRun
  assert.equal(state.moreLoading, false)
  assert.deepEqual(ids(state), [10, 11], '옛 응답이 새 목록에 섞이면 안 된다')
  assert.equal(state.paging.nextPage, 1, '쪽 번호도 새로고침 기준이다')
})

test('새로고침이 아직 진행 중일 때도 더 보기 상태는 이미 처음으로 돌아가 있다', async () => {
  const state = emptyListState()
  await runLoad(state, async () => page([1, 2], 60))
  const more = deferred()
  const moreRun = runLoadMore(state, () => more.promise)

  const refresh = deferred()
  const refreshRun = runLoad(state, () => refresh.promise)
  assert.equal(state.moreLoading, false)
  assert.equal(state.moreError, null)
  assert.equal(state.paging.nextPage, 0, '낡은 쪽 번호가 남아 있으면 안 된다')

  refresh.resolve(page([10], 12))
  await refreshRun
  more.resolve(page([3], 60))
  await moreRun
  assert.equal(state.moreLoading, false)
})

test('새로고침 뒤에는 더 보기를 다시 눌러 다음 쪽을 받을 수 있다', async () => {
  const state = emptyListState()
  await runLoad(state, async () => page([1, 2], 60))
  const staleMore = deferred()
  const staleRun = runLoadMore(state, () => staleMore.promise)
  await runLoad(state, async () => page([10, 11], 60))

  const requested = []
  await runLoadMore(state, async (p) => {
    requested.push(p)
    return page([12, 13], 60)
  })
  assert.deepEqual(requested, [1])
  assert.deepEqual(ids(state), [10, 11, 12, 13])
  assert.equal(state.moreLoading, false)

  staleMore.resolve(page([3, 4], 60))
  await staleRun
  assert.deepEqual(ids(state), [10, 11, 12, 13])
})

test('옛 더 보기의 실패도 새로고침 뒤 상태에 오류를 남기지 않는다', async () => {
  const state = emptyListState()
  await runLoad(state, async () => page([1, 2], 60))
  const more = deferred()
  const moreRun = runLoadMore(state, () => more.promise)
  await runLoad(state, async () => page([10], 12))
  more.reject(new Error('네트워크'))
  await moreRun
  assert.equal(state.moreError, null)
  assert.equal(state.moreLoading, false)
})

test('더 보기가 실패해 오류가 떠 있던 뒤 새로고침하면 그 오류는 지워진다', async () => {
  const state = emptyListState()
  await runLoad(state, async () => page([1, 2], 60))
  await runLoadMore(state, async () => {
    throw new Error('일시 오류')
  })
  assert.equal(state.moreError.message, '일시 오류')
  await runLoad(state, async () => page([10, 11], 60))
  assert.equal(state.moreError, null)
  assert.equal(state.moreLoading, false)
})

test('옛 새로고침이 늦게 끝나도 더 나중 새로고침의 결과를 덮지 않는다', async () => {
  const state = emptyListState()
  const first = deferred()
  const firstRun = runLoad(state, () => first.promise)
  const second = deferred()
  const secondRun = runLoad(state, () => second.promise)
  second.resolve(page([2], 1))
  await secondRun
  first.resolve(page([1], 1))
  await firstRun
  assert.deepEqual(ids(state), [2])
  assert.equal(state.loading, false)
})

test('더 보기가 실패하면 같은 쪽 번호로 다시 부르고 성공하면 쪽 번호가 하나 는다', async () => {
  const state = emptyListState()
  await runLoad(state, async () => page([1, 2], 60))
  await runLoadMore(state, async () => {
    throw new Error('일시 오류')
  })
  assert.equal(state.moreError.message, '일시 오류')
  assert.equal(state.moreLoading, false)
  assert.equal(state.paging.nextPage, 1)

  const requested = []
  await runLoadMore(state, async (p) => {
    requested.push(p)
    return page([3], 60)
  })
  assert.deepEqual(requested, [1])
  assert.equal(state.paging.nextPage, 2)
  assert.equal(state.moreError, null)
})

test('전체 새로고침이 실패하면 오류를 두고 목록은 비운다', async () => {
  const state = emptyListState()
  await runLoad(state, async () => page([1, 2], 60))
  await runLoad(
    state,
    async () => {
      throw new Error('서버 오류')
    },
    (e) => ({ message: e.message }),
  )
  assert.equal(state.loadError.message, '서버 오류')
  assert.equal(state.loading, false)
  assert.deepEqual(ids(state), [])
})

test('열린 개수는 받은 쪽의 내용이 아니라 서버 값을 따른다: 열린 링크가 둘째 쪽에 있어도 첫 쪽부터 5개로 보인다', async () => {
  const state = emptyListState()
  // 첫 쪽(50건)에는 열린 링크가 없지만 서버는 전체 기준 5를 준다
  await runLoad(state, async () => page([1, 2], 60, 5))
  assert.equal(state.paging.openCount, 5)
  await runLoadMore(state, async () => page([3, 4], 60, 5))
  assert.equal(state.paging.openCount, 5)
})

test('새로고침하면 열린 개수는 새 응답 값으로 바뀐다 (회수 뒤 낡은 값이 남지 않는다)', async () => {
  const state = emptyListState()
  await runLoad(state, async () => page([1], 3, 5))
  assert.equal(state.paging.openCount, 5)
  const refresh = deferred()
  const run = runLoad(state, () => refresh.promise)
  assert.equal(state.paging.openCount, null, '새로 받기 전에는 모른다(낡은 값을 보이지 않는다)')
  refresh.resolve(page([1], 3, 4))
  await run
  assert.equal(state.paging.openCount, 4)
})

// ---- S-31 연장·회수 뒤 새로고침: 목록을 둔 채 바꾼다(로딩 표시로 바꾸면 화면이 짧아져 스크롤이 튄다) ----

test('새로고침하는 동안 보이던 목록과 열린 개수를 그대로 두고, 받으면 한 번에 바꾼다', async () => {
  const state = emptyListState()
  await runLoad(state, async () => page([1, 2], 2, 2))
  const pending = deferred()
  const run = runRefresh(state, () => pending.promise)
  assert.equal(state.loading, false)
  assert.deepEqual(ids(state), [1, 2])
  assert.equal(state.paging.openCount, 2)
  pending.resolve(page([3, 1, 2], 3, 3))
  assert.equal(await run, false)
  assert.deepEqual(ids(state), [3, 1, 2])
  assert.equal(state.paging.openCount, 3)
})

test('"더 보기"로 받은 쪽까지 다시 받아 목록이 줄지 않는다', async () => {
  const state = emptyListState()
  await runLoad(state, async () => page([1, 2], 4))
  await runLoadMore(state, async () => page([3, 4], 4))
  const asked = []
  await runRefresh(state, async (n) => {
    asked.push(n)
    return page(n === 0 ? [1, 2] : [3, 4], 4)
  })
  assert.deepEqual(asked, [0, 1])
  assert.deepEqual(ids(state), [1, 2, 3, 4])
  assert.equal(state.paging.nextPage, 2)
})

test('새로고침 중에 누른 "더 보기"가 먼저 끝나도 그 쪽이 사라지지 않는다', async () => {
  const state = emptyListState()
  await runLoad(state, async () => page([1, 2], 4))
  const first = deferred()
  const asked = []
  const run = runRefresh(state, (n) => {
    asked.push(n)
    return n === 0 ? first.promise : Promise.resolve(page([3, 4], 4))
  })
  await runLoadMore(state, async () => page([3, 4], 4))
  first.resolve(page([1, 2], 4))
  await run
  assert.deepEqual(asked, [0, 1])
  assert.deepEqual(ids(state), [1, 2, 3, 4])
})

test('새로고침이 실패하면 목록을 그대로 두고 refreshError 에 담는다. 다시 받으면 지워진다', async () => {
  const state = emptyListState()
  await runLoad(state, async () => page([1, 2], 2))
  const failed = await runRefresh(state, async () => {
    throw new Error('서버 오류')
  })
  assert.equal(failed, true)
  assert.equal(state.refreshError.message, '서버 오류')
  assert.equal(state.loadError, null)
  assert.deepEqual(ids(state), [1, 2])
  assert.equal(await runRefresh(state, async () => page([1], 1)), false)
  assert.equal(state.refreshError, null)
})

test('늦게 온 옛 새로고침은 나중 새로고침의 결과를 덮지 않고, 실패도 알리지 않는다', async () => {
  const state = emptyListState()
  await runLoad(state, async () => page([1, 2], 2))
  const old = deferred()
  const oldRun = runRefresh(state, () => old.promise)
  await runRefresh(state, async () => page([9], 1))
  old.reject(new Error('늦은 실패'))
  assert.equal(await oldRun, false)
  assert.equal(state.refreshError, null)
  assert.deepEqual(ids(state), [9])
})

test('보이는 목록이 없으면 처음 불러오기와 같이 로딩 표시를 쓴다', async () => {
  const state = emptyListState()
  await runLoad(state, async () => page([], 0))
  const pending = deferred()
  const run = runRefresh(state, () => pending.promise)
  assert.equal(state.loading, true)
  pending.resolve(page([1], 1))
  await run
  assert.equal(state.loading, false)
  assert.deepEqual(ids(state), [1])
})

test('서버가 받아들인 변경은 새로고침 전에 그 카드와 열린 개수에 반영한다', async () => {
  const state = emptyListState()
  await runLoad(state, async () => ({
    content: [
      { id: 1, status: 'OPEN' },
      { id: 2, status: 'OPEN' },
    ],
    totalElements: 2,
    openCount: 2,
  }))
  patchShareItem(state, 1, { status: 'REVOKED' }, -1)
  assert.equal(state.paging.items[0].status, 'REVOKED')
  assert.equal(state.paging.items[1].status, 'OPEN')
  assert.equal(state.paging.openCount, 1)
  patchShareItem(state, 99, { status: 'REVOKED' }, -1)
  assert.equal(state.paging.openCount, 1, '목록에 없으면 그대로 둔다')
})
