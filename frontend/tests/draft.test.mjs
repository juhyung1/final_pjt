import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { createLeaveGate, draftKey, parseDraft, shouldRestoreDraft } from '../src/utils/draft.ts'

test('draftKey: 계정과 글 번호가 키에 들어간다', () => {
  assert.equal(draftKey('post', 7, 'new'), 'draft:post:7:new')
  assert.notEqual(draftKey('post', 7, 12), draftKey('post', 8, 12))
  assert.notEqual(draftKey('post', 7, 12), draftKey('post', 7, 13))
})

test('parseDraft: 저장한 모양만 읽고 나머지는 null', () => {
  assert.deepEqual(parseDraft('{"savedAt":10,"value":{"a":1}}'), { savedAt: 10, value: { a: 1 } })
  assert.equal(parseDraft(null), null)
  assert.equal(parseDraft('not json'), null)
  assert.equal(parseDraft('{"value":1}'), null)
  assert.equal(parseDraft('{"savedAt":"x","value":1}'), null)
  assert.equal(parseDraft('3'), null)
})

test('shouldRestoreDraft: 처음 값과 다를 때만 불러온다', () => {
  const draft = { savedAt: 100, value: { title: 'a' } }
  assert.equal(shouldRestoreDraft(draft, JSON.stringify({ title: '' })), true)
  assert.equal(shouldRestoreDraft(draft, JSON.stringify({ title: 'a' })), false)
  assert.equal(shouldRestoreDraft(null, '{}'), false)
})

test('shouldRestoreDraft: 수정 화면은 서버 글이 더 새로우면 불러오지 않는다', () => {
  const draft = { savedAt: 100, value: { title: 'a' } }
  const base = JSON.stringify({ title: 'server' })
  assert.equal(shouldRestoreDraft(draft, base, 50), true)
  assert.equal(shouldRestoreDraft(draft, base, 100), false)
  assert.equal(shouldRestoreDraft(draft, base, 200), false)
  assert.equal(shouldRestoreDraft(draft, base, undefined), true)
})

test('createLeaveGate: 바뀐 것이 없으면 막지 않고, 바뀌었으면 막고 가려던 곳을 기억한다', () => {
  const gate = createLeaveGate()
  assert.equal(gate.check(false, '/a'), false)
  assert.equal(gate.check(true, '/a'), true)
  assert.equal(gate.check(true, '/b'), true) // 다시 시도하면 가려던 곳이 바뀐다
  assert.equal(gate.allow(), '/b')
})

test('createLeaveGate: 나가기를 확인하면 한 번 통과시키고, 끝나면 다시 막는다', () => {
  const gate = createLeaveGate()
  gate.check(true, '/a')
  assert.equal(gate.allow(), '/a')
  assert.equal(gate.check(true, '/a'), false) // 확인한 이동은 통과
  gate.reset()
  assert.equal(gate.check(true, '/c'), true)
  assert.equal(gate.allow(), '/c')
  assert.equal(gate.allow(), null) // 막은 곳이 없으면 통과시키지 않는다
})

test('임시저장 이탈 확인은 네이티브 confirm 이 아니라 앱 확인창(BaseConfirm)을 쓴다', () => {
  const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
  const draft = read('../src/composables/useDraft.ts')
  assert.doesNotMatch(draft, /window\.confirm/)
  assert.match(draft, /beforeunload/) // 탭 닫기는 브라우저 기본 안내 그대로
  for (const view of ['../src/views/community/PostFormView.vue', '../src/views/record/ExperimentRetroView.vue']) {
    const src = read(view)
    assert.match(src, /<BaseConfirm/)
    assert.match(src, /\.confirmLeave"/)
  }
})
