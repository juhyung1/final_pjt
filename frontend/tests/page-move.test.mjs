import assert from 'node:assert/strict'
import test from 'node:test'
import { isPageMove } from '../src/utils/scrollRestore.ts'

const at = (path, meta = {}) => ({ path, meta, matched: [{}] })

test('앱 안에서 화면이 바뀌면 전환을 넣는다', () => {
  assert.equal(isPageMove(at('/experiments/1'), at('/experiments')), true)
  assert.equal(isPageMove(at('/jobs'), at('/analysis')), true)
  assert.equal(isPageMove(at('/experiments/2'), at('/experiments/1')), true)
})

test('쿼리만 바뀌는 이동, 실험실 탭, 처음 열기에는 넣지 않는다', () => {
  assert.equal(isPageMove(at('/postings'), at('/postings')), false)
  assert.equal(isPageMove(at('/experiments/challenges'), at('/experiments')), false)
  assert.equal(isPageMove(at('/jobs'), { path: '/', meta: {}, matched: [] }), false)
})

test('첫 화면·로그인을 오가는 이동에는 넣지 않는다', () => {
  assert.equal(isPageMove(at('/'), at('/login', { layout: 'auth' })), false)
  assert.equal(isPageMove(at('/welcome', { layout: 'landing' }), at('/jobs')), false)
})
