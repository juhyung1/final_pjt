import assert from 'node:assert/strict'
import test from 'node:test'
import { draftKey, parseDraft, shouldRestoreDraft } from '../src/utils/draft.ts'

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
