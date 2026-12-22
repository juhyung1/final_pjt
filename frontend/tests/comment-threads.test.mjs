import assert from 'node:assert/strict'
import test from 'node:test'
import {
  applyDelete,
  groupThreads,
  insertReply,
  isBeyondLoaded,
  loadThroughNextPage,
  placeAhead,
} from '../src/features/community/commentThreads.ts'

// 서버 응답과 같은 모양의 댓글. parentId 가 있으면 답글.
const c = (id, parentId = null, extra = {}) => ({
  id,
  postId: 1,
  author: { kind: 'USER', id: 9, nickname: 'n', mentor: false },
  body: `댓글 ${id}`,
  mine: false,
  anonymousPostAuthor: false,
  createdAt: null,
  updatedAt: null,
  parentId,
  deleted: false,
  ...extra,
})
const ids = (list) => list.map((x) => x.id)

test('groupThreads: 받은 순서대로 원댓글 아래에 답글을 붙인다', () => {
  const threads = groupThreads([c(1), c(3, 1), c(4, 1), c(2)])
  assert.deepEqual(
    threads.map((t) => [t.root.id, ids(t.replies)]),
    [
      [1, [3, 4]],
      [2, []],
    ],
  )
})

test('groupThreads: 원댓글을 아직 못 받은 답글은 따로 한 묶음이다', () => {
  assert.deepEqual(ids(groupThreads([c(5, 99)]).map((t) => t.root)), [5])
})

test('insertReply: 새 답글은 그 원댓글 묶음의 맨 끝에 들어간다', () => {
  assert.deepEqual(ids(insertReply([c(1), c(3, 1), c(2)], c(7, 1))), [1, 3, 7, 2])
  assert.deepEqual(ids(insertReply([c(1)], c(8, 50))), [1, 8])
})

test('applyDelete: 답글이 있는 원댓글은 삭제된 자리로 바뀌고 행 수는 그대로다', () => {
  const out = applyDelete([c(1, null, { mine: true }), c(3, 1), c(2)], c(1), false)
  assert.equal(out.removedRows, 0)
  assert.equal(out.needsReload, false)
  assert.deepEqual(
    out.comments.map((x) => [x.id, x.deleted, x.body, x.mine]),
    [
      [1, true, '', false],
      [3, false, '댓글 3', false],
      [2, false, '댓글 2', false],
    ],
  )
})

test('applyDelete: 마지막 답글을 지우면 삭제된 원댓글 자리도 빠진다', () => {
  const out = applyDelete([c(1, null, { deleted: true, body: '' }), c(3, 1), c(2)], c(3, 1), false)
  assert.deepEqual(ids(out.comments), [2])
  assert.equal(out.removedRows, 2)
})

test('applyDelete: 답글 없는 원댓글·남은 답글이 있는 답글은 그 행만 빠진다', () => {
  assert.deepEqual(ids(applyDelete([c(1), c(2)], c(1), false).comments), [2])
  const out = applyDelete([c(1, null, { deleted: true }), c(3, 1), c(4, 1)], c(3, 1), false)
  assert.deepEqual(ids(out.comments), [1, 4])
  assert.equal(out.removedRows, 1)
})

test('applyDelete: 마지막 묶음이고 더 받을 쪽이 있으면 답글이 뒤에 있을 수 있어 다시 받는다', () => {
  assert.equal(applyDelete([c(1), c(2)], c(2), true).needsReload, true)
  assert.equal(applyDelete([c(1), c(2)], c(1), true).needsReload, false)
})

test('isBeyondLoaded: 더 받을 쪽이 있을 때 마지막 묶음이나 없는 묶음의 답글만 받은 범위 밖이다', () => {
  const loaded = [c(1), c(3, 1), c(2)]
  assert.equal(isBeyondLoaded(loaded, c(9, 2), true), true)
  assert.equal(isBeyondLoaded(loaded, c(9, 50), true), true)
  assert.equal(isBeyondLoaded(loaded, c(9, 1), true), false)
  assert.equal(isBeyondLoaded(loaded, c(9, 2), false), false)
})

test('placeAhead: 앞서 넣은 새 답글은 아직 안 왔으면 묶음 끝에, 왔으면 서버가 보낸 자리에 둔다', () => {
  const reply = c(9, 1)
  const notYet = placeAhead([c(1), c(3, 1), c(4, 1), c(2)], [reply])
  assert.deepEqual(ids(notYet.comments), [1, 3, 4, 9, 2])
  assert.deepEqual(ids(notYet.ahead), [9])
  const done = placeAhead([c(1), c(3, 1), reply, c(2)], notYet.ahead)
  assert.deepEqual(ids(done.comments), [1, 3, 9, 2])
  assert.deepEqual(done.ahead, [])
})

// 서버처럼 원댓글 묶음 순서로 쪽을 나눠 준다. calls 는 요청한 쪽 번호.
function fakeServer(rows, size) {
  const calls = []
  const fetchPage = async (page) => {
    calls.push(page)
    return { content: rows.slice(page * size, (page + 1) * size), totalElements: rows.length }
  }
  return { rows, calls, fetchPage }
}

test('loadThroughNextPage: 받은 개수 다음 쪽까지 처음부터 받는다', async () => {
  const s = fakeServer([c(1), c(2), c(3), c(4), c(5)], 2)
  const { rows, total } = await loadThroughNextPage(3, 2, s.fetchPage)
  assert.deepEqual(ids(rows), [1, 2, 3, 4])
  assert.equal(total, 5)
  assert.deepEqual(s.calls, [0, 1])
})

test('loadThroughNextPage: 남이 앞 댓글에 답글을 달아도 빠짐없이 끝난다', async () => {
  const s = fakeServer([c(1), c(2), c(3)], 2)
  const first = await loadThroughNextPage(0, 2, s.fetchPage)
  s.rows.splice(1, 0, c(9, 1))
  const { rows, total } = await loadThroughNextPage(first.rows.length, 2, s.fetchPage)
  assert.deepEqual(ids(rows), [1, 9, 2, 3])
  assert.equal(rows.length, total)
})

test('loadThroughNextPage: 남이 앞 댓글을 지우고 답글을 달아 총 개수가 같아도 지운 것은 빠지고 새 답글이 들어온다', async () => {
  const s = fakeServer([c(1), c(2), c(3), c(4)], 2)
  const first = await loadThroughNextPage(0, 2, s.fetchPage)
  s.rows.splice(0, 2, c(2), c(9, 2))
  const { rows } = await loadThroughNextPage(first.rows.length, 2, s.fetchPage)
  assert.deepEqual(ids(rows), [2, 9, 3, 4])
})

test('loadThroughNextPage: 남이 앞 댓글을 지워 쪽이 밀려도 건너뛰는 댓글이 없다', async () => {
  const s = fakeServer([c(1), c(2), c(3), c(4), c(5), c(6)], 2)
  let { rows, total } = await loadThroughNextPage(0, 2, s.fetchPage)
  s.rows.shift()
  for (let i = 0; i < 5 && rows.length < total; i++) {
    ;({ rows, total } = await loadThroughNextPage(rows.length, 2, s.fetchPage))
  }
  assert.deepEqual(ids(rows), [2, 3, 4, 5, 6])
})

test('loadThroughNextPage: 보이는 댓글 수는 서버 값을 그대로 넘긴다(안 받은 쪽의 삭제 자리도 빠진 수)', async () => {
  const fetchPage = async () => ({ content: [c(1), c(2)], totalElements: 5, visibleElements: 4 })
  const { total, visible } = await loadThroughNextPage(0, 2, fetchPage)
  assert.deepEqual([total, visible], [5, 4])
})
