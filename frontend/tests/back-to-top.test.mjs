import assert from 'node:assert/strict'
import test from 'node:test'
import { shouldShowBackToTop } from '../src/utils/backToTop.ts'

test('shouldShowBackToTop: 한 화면 높이보다 더 내려왔을 때만', () => {
  assert.equal(shouldShowBackToTop(0, 800), false)
  assert.equal(shouldShowBackToTop(800, 800), false)
  assert.equal(shouldShowBackToTop(801, 800), true)
  assert.equal(shouldShowBackToTop(500, 0), false)
})
