import assert from 'node:assert/strict'
import test from 'node:test'
import {
  emptyApplicationListState,
  emptyApplicationState,
  goApplicationPage,
  runDeleteApplication,
  runLoadApplication,
  runLoadApplicationList,
  runSaveApplication,
  selectApplicationStatus,
} from '../src/api/applicationFlows.ts'

// S-20 "내 공고 관리"와 S-21 "지원 현황" 탭의 겹친 요청 규칙을 직접 확인한다 (화면·네트워크 없이). 순서는 Promise 를 손으로 풀어 만든다.

function deferred() {
  let resolve
  let reject
  const promise = new Promise((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

const app = (id, status = 'APPLIED', extra = {}) => ({
  id,
  postingId: 3,
  title: `공고 ${id}`,
  company: '회사',
  expiresAt: null,
  expired: false,
  status,
  memo: '',
  appliedAt: '',
  updatedAt: '2026-12-05T10:00:00',
  ...extra,
})
const apiError = (status, code, message = '서버 문구', fieldErrors = []) => ({
  status,
  code,
  message,
  fieldErrors,
})
const form = (status = 'APPLIED', memo = '', appliedAt = '') => ({ status, memo, appliedAt })

// ---------- 불러오기 ----------

test('불러오기: 응답을 saved 에 두고 loading 을 끈다', async () => {
  const state = emptyApplicationState()
  assert.equal(state.loading, true)
  await runLoadApplication(state, async () => app(1))
  assert.equal(state.saved.id, 1)
  assert.equal(state.loading, false)
  assert.equal(state.loadError, null)
})

test('불러오기: 404 APPLICATION_NOT_FOUND 는 오류가 아니라 "아직 없음"이다', async () => {
  const state = emptyApplicationState()
  await runLoadApplication(state, async () => {
    throw apiError(404, 'APPLICATION_NOT_FOUND')
  })
  assert.equal(state.saved, null)
  assert.equal(state.loadError, null)
  assert.equal(state.loading, false)
})

test('불러오기: 다른 오류(없는 공고 404 · 500 · 네트워크)는 loadError 에 둔다', async () => {
  for (const error of [
    apiError(404, 'POSTING_NOT_FOUND'),
    apiError(500, 'INTERNAL_ERROR'),
    apiError(0, 'NETWORK_ERROR'),
  ]) {
    const state = emptyApplicationState()
    await runLoadApplication(state, async () => {
      throw error
    })
    assert.equal(state.saved, null)
    assert.equal(state.loadError.code, error.code)
    assert.equal(state.loading, false)
  }
})

test('불러오기: 늦게 온 옛 응답이 나중 응답을 덮지 않는다', async () => {
  const state = emptyApplicationState()
  const slow = deferred()
  const fast = deferred()
  const first = runLoadApplication(state, () => slow.promise)
  const second = runLoadApplication(state, () => fast.promise)
  fast.resolve(app(2, 'OFFER'))
  await second
  slow.resolve(app(1, 'PLANNED'))
  await first
  assert.equal(state.saved.id, 2)
  assert.equal(state.loading, false)
})

test('불러오기: 저장 중에는 시작하지 않는다', async () => {
  const state = emptyApplicationState()
  state.loading = false
  state.saving = true
  let called = false
  await runLoadApplication(state, async () => {
    called = true
    return app(1)
  })
  assert.equal(called, false)
})

// ---------- 저장 ----------

function ready() {
  const state = emptyApplicationState()
  state.loading = false
  return state
}

test('저장: 규칙에 안 맞으면 서버에 보내지 않고 fieldErrors 를 둔다', async () => {
  const state = ready()
  let sent = 0
  const ok = await runSaveApplication(state, form('', '가'.repeat(501)), {
    send: async () => {
      sent += 1
    },
  })
  assert.equal(ok, false)
  assert.equal(sent, 0)
  assert.deepEqual(Object.keys(state.fieldErrors).sort(), ['memo', 'status'])
  assert.equal(state.saveError, '입력한 내용을 확인해 주세요.')
  assert.equal(state.saving, false)
})

test('저장: 정리한 본문(메모 공백 제거·지원 예정은 지원일 null)을 보내고 응답을 saved 에 둔다', async () => {
  const state = ready()
  let body = null
  const ok = await runSaveApplication(state, form('APPLIED', ' 메모 ', '2026-12-01'), {
    send: async (payload) => {
      body = payload
      return app(9, 'APPLIED', { memo: '메모', appliedAt: '2026-12-01' })
    },
  })
  assert.equal(ok, true)
  assert.deepEqual(body, { status: 'APPLIED', memo: '메모', appliedAt: '2026-12-01' })
  assert.equal(state.saved.id, 9)
  assert.equal(state.notice, 'saved')
  assert.equal(state.saveError, '')
  assert.deepEqual(state.fieldErrors, {})
  assert.equal(state.saving, false)
})

test('저장: 서버가 거절하면 서버 fieldErrors 와 문구를 두고 saved 는 그대로다', async () => {
  const state = ready()
  state.saved = app(1, 'PLANNED')
  const ok = await runSaveApplication(state, form('APPLIED'), {
    send: async () => {
      throw apiError(400, 'VALIDATION_FAILED', '서버', [
        { field: 'memo', reason: '메모는 500자까지' },
      ])
    },
  })
  assert.equal(ok, false)
  assert.equal(state.saved.status, 'PLANNED')
  assert.equal(state.fieldErrors.memo, '메모는 500자까지')
  assert.equal(state.saveError, '메모는 500자까지 적을 수 있어요.')
  assert.equal(state.notice, '')
})

test('저장: INVALID_APPLIED_AT 는 서버 문구를 그대로 보인다', async () => {
  const state = ready()
  await runSaveApplication(state, form('APPLIED'), {
    send: async () => {
      throw apiError(400, 'INVALID_APPLIED_AT', '지원일은 yyyy-MM-dd 날짜로 주세요.')
    },
  })
  assert.equal(state.saveError, '지원일은 yyyy-MM-dd 날짜로 주세요.')
})

test('저장: 이미 보내는 중이면 두 번째 누름은 보내지 않는다', async () => {
  const state = ready()
  const gate = deferred()
  let sent = 0
  const first = runSaveApplication(state, form('APPLIED'), {
    send: async () => {
      sent += 1
      return gate.promise
    },
  })
  const second = await runSaveApplication(state, form('APPLIED'), {
    send: async () => {
      sent += 1
    },
  })
  assert.equal(second, false)
  assert.equal(sent, 1)
  gate.resolve(app(1))
  assert.equal(await first, true)
})

test('저장: 불러오는 중이거나 지우는 중이면 보내지 않는다', async () => {
  for (const busy of [{ loading: true }, { deleting: true }]) {
    const state = { ...ready(), ...busy }
    let sent = 0
    const ok = await runSaveApplication(state, form('APPLIED'), {
      send: async () => {
        sent += 1
      },
    })
    assert.equal(ok, false)
    assert.equal(sent, 0)
  }
})

test('저장 중에 도착한 옛 불러오기 응답이 방금 저장한 값을 되돌리지 못한다', async () => {
  const state = emptyApplicationState()
  const slowLoad = deferred()
  const load = runLoadApplication(state, () => slowLoad.promise)
  // 불러오는 중에는 저장이 시작되지 않으므로, 불러오기가 끝나(loading=false) 저장한 뒤 옛 번호표 응답이 오는 순서를 만든다
  state.loading = false
  await runSaveApplication(state, form('OFFER'), { send: async () => app(5, 'OFFER') })
  slowLoad.resolve(app(5, 'PLANNED'))
  await load
  assert.equal(state.saved.status, 'OFFER')
})

test('삭제 중에 도착한 옛 불러오기 응답이 방금 지운 결과를 되돌리지 못한다', async () => {
  const state = emptyApplicationState()
  const slowLoad = deferred()
  const load = runLoadApplication(state, () => slowLoad.promise)
  state.loading = false
  state.saved = app(5, 'OFFER')
  await runDeleteApplication(state, { send: async () => {} })
  slowLoad.resolve(app(5, 'OFFER'))
  await load
  assert.equal(state.saved, null)
})

// ---------- 삭제 ----------

test('삭제: 성공하면 saved 가 null 이고 notice 가 deleted 다', async () => {
  const state = ready()
  state.saved = app(1)
  const ok = await runDeleteApplication(state, { send: async () => {} })
  assert.equal(ok, true)
  assert.equal(state.saved, null)
  assert.equal(state.notice, 'deleted')
  assert.equal(state.deleting, false)
})

test('삭제: 실패하면 deleteError 에 문구를 두고 saved 는 그대로다', async () => {
  const state = ready()
  state.saved = app(1)
  const ok = await runDeleteApplication(state, {
    send: async () => {
      throw apiError(500, 'INTERNAL_ERROR', '서버가 잠시 어려워요.')
    },
  })
  assert.equal(ok, false)
  assert.equal(state.saved.id, 1)
  assert.equal(state.deleteError, '서버가 잠시 어려워요.')
  assert.equal(state.deleting, false)
})

test('삭제: 두 번 눌러도 한 번만 보낸다', async () => {
  const state = ready()
  state.saved = app(1)
  const gate = deferred()
  let sent = 0
  const first = runDeleteApplication(state, {
    send: async () => {
      sent += 1
      return gate.promise
    },
  })
  const second = await runDeleteApplication(state, {
    send: async () => {
      sent += 1
    },
  })
  assert.equal(second, false)
  assert.equal(sent, 1)
  gate.resolve()
  assert.equal(await first, true)
})

// ---------- 목록 ----------

const page = (items, totalElements = items.length) => ({ content: items, totalElements })

test('목록: 지금의 status·page 로 받아 items·total 에 둔다', async () => {
  const state = emptyApplicationListState()
  state.status = 'OFFER'
  state.page = 1
  let asked = null
  await runLoadApplicationList(state, async (q) => {
    asked = q
    return page([app(1, 'OFFER')], 21)
  })
  assert.deepEqual(asked, { status: 'OFFER', page: 1 })
  assert.equal(state.items.length, 1)
  assert.equal(state.total, 21)
  assert.equal(state.loading, false)
})

test('목록: 탭을 빨리 바꿔도 늦게 온 옛 응답이 덮지 않는다', async () => {
  const state = emptyApplicationListState()
  const slow = deferred()
  const fast = deferred()
  const first = runLoadApplicationList(state, () => slow.promise)
  selectApplicationStatus(state, 'REJECTED')
  const second = runLoadApplicationList(state, () => fast.promise)
  fast.resolve(page([app(2, 'REJECTED')]))
  await second
  slow.resolve(page([app(1, 'APPLIED'), app(3, 'APPLIED')]))
  await first
  assert.deepEqual(
    state.items.map((i) => i.id),
    [2],
  )
  assert.equal(state.loading, false)
})

test('목록: 마지막 쪽이 비면 앞쪽으로 한 번 더 받는다', async () => {
  const state = emptyApplicationListState()
  state.page = 2
  const asked = []
  await runLoadApplicationList(state, async (q) => {
    asked.push(q.page)
    return q.page === 2 ? page([], 21) : page([app(1)], 21)
  })
  assert.deepEqual(asked, [2, 1])
  assert.equal(state.page, 1)
  assert.equal(state.items.length, 1)
})

test('목록: 전체가 0건이면 0쪽으로 돌아가 한 번 더 받는다', async () => {
  const state = emptyApplicationListState()
  state.page = 1
  const asked = []
  await runLoadApplicationList(state, async (q) => {
    asked.push(q.page)
    return page([], 0)
  })
  assert.deepEqual(asked, [1, 0])
  assert.equal(state.page, 0)
  assert.deepEqual(state.items, [])
})

test('목록: 실패하면 items 를 비우고 error 에 둔다', async () => {
  const state = emptyApplicationListState()
  state.items = [app(1)]
  state.total = 1
  await runLoadApplicationList(
    state,
    async () => {
      throw apiError(500, 'INTERNAL_ERROR')
    },
    (e) => e,
  )
  assert.deepEqual(state.items, [])
  assert.equal(state.total, 0)
  assert.equal(state.error.code, 'INTERNAL_ERROR')
  assert.equal(state.loading, false)
})

test('목록: 상태를 바꾸면 첫 쪽으로 가고 같은 상태면 바꾸지 않는다', () => {
  const state = emptyApplicationListState()
  state.page = 3
  assert.equal(selectApplicationStatus(state, 'OFFER'), true)
  assert.equal(state.status, 'OFFER')
  assert.equal(state.page, 0)
  state.page = 2
  assert.equal(selectApplicationStatus(state, 'OFFER'), false)
  assert.equal(state.page, 2)
})

test('목록: 쪽 이동은 범위 안의 다른 쪽일 때만 한다', () => {
  const state = emptyApplicationListState()
  state.total = 45 // 20개씩 3쪽(0~2)
  assert.equal(goApplicationPage(state, 1), true)
  assert.equal(state.page, 1)
  assert.equal(goApplicationPage(state, 1), false)
  assert.equal(goApplicationPage(state, 3), false)
  assert.equal(goApplicationPage(state, -1), false)
  assert.equal(goApplicationPage(state, 1.5), false)
  assert.equal(goApplicationPage(state, 2), true)
  assert.equal(state.page, 2)
})
