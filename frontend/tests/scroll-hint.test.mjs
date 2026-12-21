import assert from 'node:assert/strict'
import test from 'node:test'
import { shouldShowScrollHint } from '../src/utils/scrollHint.ts'

test('shouldShowScrollHint: 스크롤할 수 있고 맨 위 근처일 때만', () => {
  assert.equal(shouldShowScrollHint(0, 800, 2000), true)
  assert.equal(shouldShowScrollHint(80, 800, 2000), true)
  assert.equal(shouldShowScrollHint(81, 800, 2000), false)
})

test('shouldShowScrollHint: 한 화면에 다 들어오면 보이지 않는다', () => {
  assert.equal(shouldShowScrollHint(0, 800, 800), false)
  assert.equal(shouldShowScrollHint(0, 800, 810), false)
  assert.equal(shouldShowScrollHint(0, 800, 830), true)
})

test('shouldShowScrollHint: 화면 높이를 모르면 보이지 않는다', () => {
  assert.equal(shouldShowScrollHint(0, 0, 2000), false)
})
