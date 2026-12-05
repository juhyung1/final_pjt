import assert from 'node:assert/strict'
import test from 'node:test'
import {
  discardIdleDraft,
  draftFor,
  emptyScheduleState,
  runDeleteSchedule,
  runLoadSchedules,
  runSaveSchedule,
  selectDraftTarget,
  selectScheduleMonth,
} from '../src/api/scheduleFlows.ts'

// S-34 내 일정의 겹친 요청 규칙을 직접 확인한다 (화면·네트워크 없이). 순서는 Promise 를 손으로 풀어 만든다.

function deferred() {
  let resolve
  let reject
  const promise = new Promise((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

const sched = (id, scheduleDate = '2026-12-10', extra = {}) => ({
  id,
  type: 'ETC',
  title: `일정 ${id}`,
  scheduleDate,
  scheduleTime: '',
  memo: '',
  postingId: null,
  postingTitle: '',
  ...extra,
})
const apiError = (status, code, message = '서버 문구', fieldErrors = []) => ({
  status,
  code,
  message,
  fieldErrors,
})
const form = (extra = {}) => ({
  type: 'ETC',
  title: '일정',
  scheduleDate: '2026-12-10',
  scheduleTime: '',
  memo: '',
  postingId: '',
  ...extra,
})

// ---------- 불러오기 ----------

test('불러오기: 보고 있는 달의 첫날·마지막 날로 요청하고 응답을 items 에 둔다', async () => {
  const state = emptyScheduleState('2026-12')
  assert.equal(state.loading, true)
  const calls = []
  await runLoadSchedules(state, async (range) => {
    calls.push(range)
    return { items: [sched(1), sched(2)] }
  })
  assert.deepEqual(calls, [{ from: '2026-12-01', to: '2026-12-31' }])
  assert.deepEqual(
    state.items.map((i) => i.id),
    [1, 2],
  )
  assert.equal(state.loading, false)
  assert.equal(state.error, null)
})

test('불러오기: 실패하면 items 를 비우고 error 에 두며 loading 을 끈다', async () => {
  const state = emptyScheduleState('2026-12')
  state.items = [sched(1)]
  await runLoadSchedules(state, async () => {
    throw apiError(500, 'INTERNAL_ERROR')
  })
  assert.deepEqual(state.items, [])
  assert.equal(state.error.code, 'INTERNAL_ERROR')
  assert.equal(state.loading, false)
  // 다시 불러오면 오류가 지워진다
  await runLoadSchedules(state, async () => ({ items: [sched(2)] }))
  assert.equal(state.error, null)
  assert.equal(state.items.length, 1)
})

test('불러오기: 달을 빨리 넘길 때 늦게 온 옛 응답이 나중 응답을 덮지 않는다', async () => {
  const state = emptyScheduleState('2026-12')
  const slow = deferred()
  const fast = deferred()
  const first = runLoadSchedules(state, () => slow.promise)
  selectScheduleMonth(state, 1)
  const second = runLoadSchedules(state, () => fast.promise)
  fast.resolve({ items: [sched(2, '2027-01-05')] })
  await second
  slow.resolve({ items: [sched(1, '2026-12-10')] })
  await first
  assert.equal(state.month, '2027-01')
  assert.deepEqual(
    state.items.map((i) => i.id),
    [2],
  )
  assert.equal(state.loading, false)
})

test('불러오기: 늦게 온 옛 오류도 나중 응답을 덮지 않고, 옛 응답이 loading 을 끄지 않는다', async () => {
  const state = emptyScheduleState('2026-12')
  const slow = deferred()
  const fast = deferred()
  const first = runLoadSchedules(state, () => slow.promise)
  const second = runLoadSchedules(state, () => fast.promise)
  slow.reject(apiError(500, 'INTERNAL_ERROR'))
  await first
  assert.equal(state.error, null)
  assert.equal(state.loading, true)
  fast.resolve({ items: [sched(2)] })
  await second
  assert.equal(state.error, null)
  assert.equal(state.loading, false)
  assert.deepEqual(
    state.items.map((i) => i.id),
    [2],
  )
})

// ---------- 달 옮기기 ----------

test('달 옮기기: 한 달씩 앞뒤, 바뀌면 true, 같은 달이거나 범위 밖이면 false', () => {
  const state = emptyScheduleState('2026-12')
  assert.equal(selectScheduleMonth(state, 1), true)
  assert.equal(state.month, '2027-01')
  assert.equal(selectScheduleMonth(state, -2), true)
  assert.equal(state.month, '2026-11')
  assert.equal(selectScheduleMonth(state, '2026-12'), true)
  assert.equal(selectScheduleMonth(state, '2026-12'), false)
  assert.equal(selectScheduleMonth(state, 0), false)
  assert.equal(state.month, '2026-12')
  // 서버가 받는 범위(2000-01~2100-12) 밖이거나 달 글자가 아니면 옮기지 않는다
  for (const bad of ['1999-12', '2101-01', '2026-13', '2026-1', 'abc', '', null]) {
    assert.equal(selectScheduleMonth(state, bad), false, String(bad))
    assert.equal(state.month, '2026-12')
  }
  const edge = emptyScheduleState('2000-01')
  assert.equal(selectScheduleMonth(edge, -1), false)
  assert.equal(edge.month, '2000-01')
  const last = emptyScheduleState('2100-12')
  assert.equal(selectScheduleMonth(last, 1), false)
})

// ---------- 저장 ----------

test('저장(만들기): 규칙에 안 맞으면 요청을 보내지 않고 칸마다 오류를 둔다', async () => {
  const state = emptyScheduleState('2026-12')
  let sent = 0
  const result = await runSaveSchedule(state, form({ type: '', title: '' }), {
    send: async () => {
      sent++
    },
  })
  assert.equal(result, 'invalid')
  assert.equal(sent, 0)
  assert.deepEqual(Object.keys(state.fieldErrors).sort(), ['title', 'type'])
  assert.equal(state.saveError, '입력한 내용을 확인해 주세요.')
  assert.equal(state.saving, false)
})

test('저장(만들기): 본문은 서버 모양으로 만들고, 성공하면 번호표를 올리고 방금 만든 일정의 달로 옮긴다', async () => {
  const state = emptyScheduleState('2026-12')
  const seqBefore = state.seq
  let body
  const result = await runSaveSchedule(
    state,
    form({
      title: '  새 일정 ',
      scheduleDate: '2027-02-03',
      scheduleTime: '09:00',
      postingId: '7',
    }),
    {
      send: async (payload) => {
        body = payload
        return sched(5, '2027-02-03')
      },
    },
  )
  assert.equal(result, 'saved')
  assert.deepEqual(body, {
    type: 'ETC',
    title: '새 일정',
    scheduleDate: '2027-02-03',
    scheduleTime: '09:00',
    memo: null,
    postingId: 7,
  })
  assert.equal(state.seq, seqBefore + 1)
  assert.equal(state.month, '2027-02')
  assert.equal(state.notice, 'created')
  assert.equal(state.saveError, '')
  assert.deepEqual(state.fieldErrors, {})
  assert.equal(state.saving, false)
})

test('저장(바꾸기): id 가 있으면 notice 가 updated 이고 같은 달에 두면 달은 그대로이다', async () => {
  const state = emptyScheduleState('2026-12')
  const result = await runSaveSchedule(state, form(), {
    id: 5,
    send: async () => sched(5, '2026-12-20'),
  })
  assert.equal(result, 'saved')
  assert.equal(state.notice, 'updated')
  assert.equal(state.month, '2026-12')
})

test('저장: 서버 검사 오류(400 VALIDATION_FAILED)는 fieldErrors 와 문구로 두고 달을 옮기지 않는다', async () => {
  const state = emptyScheduleState('2026-12')
  const result = await runSaveSchedule(state, form(), {
    send: async () => {
      throw apiError(400, 'VALIDATION_FAILED', '입력값을 확인해 주세요.', [
        { field: 'title', reason: '제목을 입력해 주세요.' },
      ])
    },
  })
  assert.equal(result, 'failed')
  assert.deepEqual(state.fieldErrors, { title: '제목을 입력해 주세요.' })
  assert.equal(state.saveError, '입력한 내용을 확인해 주세요.')
  assert.equal(state.month, '2026-12')
  assert.equal(state.notice, '')
  assert.equal(state.saving, false)
})

test('저장: 한도(409 SCHEDULE_LIMIT)·없는 공고(404)는 코드에 맞는 문구를 둔다', async () => {
  for (const [code, status, expected] of [
    ['SCHEDULE_LIMIT', 409, /500개/],
    ['POSTING_NOT_FOUND', 404, /공고/],
  ]) {
    const state = emptyScheduleState('2026-12')
    const result = await runSaveSchedule(state, form(), {
      send: async () => {
        throw apiError(status, code)
      },
    })
    assert.equal(result, 'failed', code)
    assert.match(state.saveError, expected)
  }
})

test('저장(바꾸기): 이미 지워진 일정(404 SCHEDULE_NOT_FOUND)은 gone 으로 알려 준다', async () => {
  const state = emptyScheduleState('2026-12')
  const result = await runSaveSchedule(state, form(), {
    id: 9,
    send: async () => {
      throw apiError(404, 'SCHEDULE_NOT_FOUND')
    },
  })
  assert.equal(result, 'gone')
  assert.match(state.saveError, /이미 지워졌을 수/)
})

test('저장: 저장 중에는 다른 저장·삭제를 시작하지 않는다 (busy)', async () => {
  const state = emptyScheduleState('2026-12')
  const hold = deferred()
  const first = runSaveSchedule(state, form(), { send: () => hold.promise })
  assert.equal(state.saving, true)
  let sent = 0
  assert.equal(
    await runSaveSchedule(state, form(), {
      send: async () => {
        sent++
      },
    }),
    'busy',
  )
  assert.equal(
    await runDeleteSchedule(state, {
      send: async () => {
        sent++
      },
    }),
    'busy',
  )
  assert.equal(sent, 0)
  hold.resolve(sched(1))
  assert.equal(await first, 'saved')
  assert.equal(state.saving, false)
})

test('저장 직후: 저장 전에 보낸 옛 불러오기 응답이 늦게 와도 화면을 되돌리지 못한다', async () => {
  const state = emptyScheduleState('2026-12')
  const slow = deferred()
  const staleLoad = runLoadSchedules(state, () => slow.promise)
  await runSaveSchedule(state, form(), { send: async () => sched(3) })
  // 저장이 끝난 뒤 화면이 다시 불러온다
  await runLoadSchedules(state, async () => ({ items: [sched(3)] }))
  slow.resolve({ items: [] }) // 저장 전에 보낸 옛 응답(일정이 없던 때)
  await staleLoad
  assert.deepEqual(
    state.items.map((i) => i.id),
    [3],
  )
  assert.equal(state.loading, false)
})

test('저장: 새 저장을 시작하면 지난 결과 문구와 삭제 오류가 지워진다', async () => {
  const state = emptyScheduleState('2026-12')
  state.notice = 'deleted'
  state.deleteError = '지난 삭제 오류'
  await runSaveSchedule(state, form({ title: '' }), { send: async () => sched(1) })
  assert.equal(state.notice, '')
  assert.equal(state.deleteError, '')
})

// ---------- 삭제 ----------

test('삭제: 성공하면 번호표를 올리고 notice 가 deleted 이다', async () => {
  const state = emptyScheduleState('2026-12')
  const seqBefore = state.seq
  const result = await runDeleteSchedule(state, { send: async () => {} })
  assert.equal(result, 'deleted')
  assert.equal(state.seq, seqBefore + 1)
  assert.equal(state.notice, 'deleted')
  assert.equal(state.deleting, false)
  assert.equal(state.deleteError, '')
})

test('삭제: 이미 지워진 일정(404 SCHEDULE_NOT_FOUND)은 원하던 결과라 성공이다', async () => {
  const state = emptyScheduleState('2026-12')
  const result = await runDeleteSchedule(state, {
    send: async () => {
      throw apiError(404, 'SCHEDULE_NOT_FOUND')
    },
  })
  assert.equal(result, 'deleted')
  assert.equal(state.deleteError, '')
  assert.equal(state.notice, 'deleted')
})

test('삭제: 그 밖의 오류는 deleteError 에 문구를 두고 notice 를 남기지 않는다', async () => {
  const state = emptyScheduleState('2026-12')
  const result = await runDeleteSchedule(state, {
    send: async () => {
      throw apiError(500, 'INTERNAL_ERROR', '서버가 불안정해요')
    },
  })
  assert.equal(result, 'failed')
  assert.equal(state.deleteError, '서버가 불안정해요')
  assert.equal(state.notice, '')
  assert.equal(state.deleting, false)
})

test('삭제: 삭제 중에는 다른 삭제·저장을 시작하지 않는다 (busy)', async () => {
  const state = emptyScheduleState('2026-12')
  const hold = deferred()
  const first = runDeleteSchedule(state, { send: () => hold.promise })
  assert.equal(state.deleting, true)
  assert.equal(await runDeleteSchedule(state, { send: async () => {} }), 'busy')
  assert.equal(await runSaveSchedule(state, form(), { send: async () => sched(1) }), 'busy')
  hold.resolve()
  assert.equal(await first, 'deleted')
})

// ---------- 저장 실패 뒤 입력 되돌리기 (Codex P2: 저장하는 동안 입력창을 닫았다가 실패해도 입력을 잃지 않는다) ----------

test('초안: 요청을 보내는 순간 입력을 복사해 남긴다 (응답을 기다리는 사이 입력창을 닫아도 남아 있다)', async () => {
  const state = emptyScheduleState('2026-12')
  const hold = deferred()
  const input = form({ title: '쓰던 제목', memo: '쓰던 메모' })
  const pending = runSaveSchedule(state, input, { send: () => hold.promise })
  assert.equal(state.saving, true)
  assert.deepEqual(state.draft, { key: 'new', form: input })
  assert.notEqual(state.draft.form, input, '입력 객체를 그대로 두지 않고 복사한다')
  input.title = '이후에 고친 제목'
  assert.equal(
    state.draft.form.title,
    '쓰던 제목',
    '남긴 초안은 입력창의 뒤이은 수정에 따라 바뀌지 않는다',
  )
  hold.resolve(sched(1))
  await pending
})

test('초안: 저장이 실패하면 남아 있고 같은 대상에만 돌려준다 (새 일정 / 같은 일정)', async () => {
  for (const [id, key, otherKey] of [
    [null, 'new', '5'],
    [5, '5', 'new'],
  ]) {
    const state = emptyScheduleState('2026-12')
    const input = form({ title: '실패할 입력', memo: '메모' })
    const result = await runSaveSchedule(state, input, {
      id,
      send: async () => {
        throw apiError(0, 'NETWORK_ERROR', '네트워크 오류')
      },
    })
    assert.equal(result, 'failed')
    assert.deepEqual(state.draft, { key, form: input })
    assert.deepEqual(draftFor(state, key), input)
    assert.equal(draftFor(state, otherKey), null, '다른 대상의 입력창에는 돌려주지 않는다')
  }
})

test('초안: 저장이 성공하면 지운다 (다음에 같은 대상을 열면 빈 입력이다)', async () => {
  const state = emptyScheduleState('2026-12')
  await runSaveSchedule(state, form({ title: '성공할 입력' }), { send: async () => sched(1) })
  assert.equal(state.draft, null)
  assert.equal(draftFor(state, 'new'), null)
})

test('초안: 실패한 뒤 다시 저장해 성공하면 지운다', async () => {
  const state = emptyScheduleState('2026-12')
  const input = form({ title: '다시 시도' })
  await runSaveSchedule(state, input, {
    send: async () => {
      throw apiError(0, 'NETWORK_ERROR')
    },
  })
  assert.equal(state.draft.form.title, '다시 시도')
  await runSaveSchedule(state, input, { send: async () => sched(2) })
  assert.equal(state.draft, null)
})

test('초안: 규칙에 안 맞아 요청 전에 막힌 입력은 남기지 않는다 (입력창이 열려 있다)', async () => {
  const state = emptyScheduleState('2026-12')
  await runSaveSchedule(state, form({ title: '' }), { send: async () => sched(1) })
  assert.equal(state.draft, null)
})

test('초안: 저장 중이라 거절된 요청(busy)은 지금 저장하는 입력의 초안을 덮지 않는다', async () => {
  const state = emptyScheduleState('2026-12')
  const hold = deferred()
  const pending = runSaveSchedule(state, form({ title: '저장 중인 입력' }), {
    send: () => hold.promise,
  })
  assert.equal(
    await runSaveSchedule(state, form({ title: '거절될 입력' }), {
      id: 9,
      send: async () => sched(9),
    }),
    'busy',
  )
  assert.deepEqual(state.draft, { key: 'new', form: form({ title: '저장 중인 입력' }) })
  hold.resolve(sched(1))
  await pending
})

test('초안: 다른 대상의 입력창을 열면 지우고, 같은 대상이면 그대로 둔다', async () => {
  const state = emptyScheduleState('2026-12')
  await runSaveSchedule(state, form({ title: '새 일정 초안' }), {
    send: async () => {
      throw apiError(500, 'INTERNAL_ERROR')
    },
  })
  selectDraftTarget(state, 'new')
  assert.equal(draftFor(state, 'new').title, '새 일정 초안')
  selectDraftTarget(state, '7')
  assert.equal(state.draft, null)
  assert.equal(draftFor(state, 'new'), null)
  // 지운 초안은 다시 'new' 로 돌아가도 살아나지 않는다
  selectDraftTarget(state, 'new')
  assert.equal(draftFor(state, 'new'), null)
  // 초안이 없을 때 대상을 고르는 것은 아무 일도 없다
  selectDraftTarget(state, '7')
  assert.equal(state.draft, null)
})

test('초안: 저장 중에 다른 대상을 열어 초안이 지워진 뒤 저장이 실패해도 그 입력창은 되살리지 않는다', async () => {
  const state = emptyScheduleState('2026-12')
  const hold = deferred()
  const pending = runSaveSchedule(state, form({ title: '첫 일정' }), {
    id: 3,
    send: () => hold.promise,
  })
  selectDraftTarget(state, 'new') // 사용자가 새 일정 입력창을 열었다
  assert.equal(draftFor(state, '3'), null)
  hold.reject(apiError(500, 'INTERNAL_ERROR'))
  assert.equal(await pending, 'failed')
  assert.equal(state.draft, null, '지워진 초안이 실패 때문에 되살아나지 않는다')
})

test('초안: 저장 중이 아닐 때 입력창을 닫으면 버리고, 저장 중에 닫으면 남긴다', async () => {
  const state = emptyScheduleState('2026-12')
  const hold = deferred()
  const pending = runSaveSchedule(state, form({ title: '저장 중 닫음' }), {
    send: () => hold.promise,
  })
  discardIdleDraft(state) // 저장 중에 Esc·× 로 닫았다
  assert.equal(draftFor(state, 'new').title, '저장 중 닫음')
  hold.reject(apiError(0, 'NETWORK_ERROR'))
  assert.equal(await pending, 'failed')
  assert.equal(
    draftFor(state, 'new').title,
    '저장 중 닫음',
    '실패해도 남아 있어 다시 열 때 되돌린다',
  )
  discardIdleDraft(state) // 실패 문구를 보고 취소로 닫았다
  assert.equal(state.draft, null)
  assert.equal(draftFor(state, 'new'), null)
})
