import assert from 'node:assert/strict'
import test from 'node:test'
import {
  applyDelete,
  groupThreads,
  insertReply,
  isBeyondLoaded,
  mergePage,
  visibleCount,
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

test('visibleCount: 총 행 수에서 받은 삭제 자리를 뺀다', () => {
  assert.equal(visibleCount(5, [c(1, null, { deleted: true }), c(2)]), 4)
  assert.equal(visibleCount(0, [c(1, null, { deleted: true })]), 0)
})

test('isBeyondLoaded: 더 받을 쪽이 있을 때 마지막 묶음이나 없는 묶음의 답글만 받은 범위 밖이다', () => {
  const loaded = [c(1), c(3, 1), c(2)]
  assert.equal(isBeyondLoaded(loaded, c(9, 2), true), true)
  assert.equal(isBeyondLoaded(loaded, c(9, 50), true), true)
  assert.equal(isBeyondLoaded(loaded, c(9, 1), true), false)
  assert.equal(isBeyondLoaded(loaded, c(9, 2), false), false)
})

test('mergePage: 앞서 넣은 새 답글은 서버가 보낸 자리로 가고, 사이의 댓글을 건너뛰지 않는다', () => {
  const reply = c(9, 1)
  const notYet = mergePage([c(1), c(3, 1)], [c(3, 1), c(4, 1)], [reply])
  assert.deepEqual(ids(notYet.comments), [1, 3, 4, 9])
  assert.deepEqual(ids(notYet.ahead), [9])
  const done = mergePage([c(1), c(3, 1), c(4, 1)], [c(5, 1), reply, c(2)], notYet.ahead)
  assert.deepEqual(ids(done.comments), [1, 3, 4, 5, 9, 2])
  assert.deepEqual(done.ahead, [])
})
