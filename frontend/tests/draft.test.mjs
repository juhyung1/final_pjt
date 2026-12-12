import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { createLeaveDecision, draftKey, parseDraft, shouldRestoreDraft } from '../src/utils/draft.ts'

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

test('createLeaveDecision: 확인창의 답이 막아 둔 이동의 결과가 된다', async () => {
  const decision = createLeaveDecision()
  const leave = decision.wait()
  decision.settle(true)
  assert.equal(await leave, true)
  const stay = decision.wait()
  decision.settle(false)
  assert.equal(await stay, false)
})

test('createLeaveDecision: 나가기 뒤 창이 닫히며 한 번 더 불려도 결과는 바뀌지 않는다', async () => {
  const decision = createLeaveDecision()
  const leave = decision.wait()
  decision.settle(true)
  decision.settle(false) // 창을 닫는 watch 가 부르는 경우
  assert.equal(await leave, true)
  decision.settle(true) // 기다리는 것이 없으면 아무 일도 없다
})

test('createLeaveDecision: 새 이동이 오면 이전에 기다리던 이동은 머문 것으로 끝낸다', async () => {
  const decision = createLeaveDecision()
  const first = decision.wait()
  const second = decision.wait()
  assert.equal(await first, false)
  decision.settle(true)
  assert.equal(await second, true)
})

test('useDraft: 나가기는 push 가 아니라 막아 둔 이동을 이어 가는 약속으로 처리한다', () => {
  const draft = readFileSync(new URL('../src/composables/useDraft.ts', import.meta.url), 'utf8')
  assert.match(draft, /return leaveDecision\.wait\(\)/)
  assert.match(draft, /leaveDecision\.settle\(true\)/)
  assert.doesNotMatch(draft, /router\??\.push|useRouter/)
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
