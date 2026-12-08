import assert from 'node:assert/strict'
import test from 'node:test'
import { shouldCloseBySwipe } from '../src/utils/swipeClose.ts'

test('shouldCloseBySwipe: 80px 넘게 끌면 닫힌다', () => {
  assert.equal(shouldCloseBySwipe(81, 2000), true)
  assert.equal(shouldCloseBySwipe(80, 2000), false)
})

test('shouldCloseBySwipe: 짧아도 빠르게 튕기면 닫힌다', () => {
  assert.equal(shouldCloseBySwipe(40, 50), true)
})

test('shouldCloseBySwipe: 거의 안 움직였거나 느리면 닫히지 않는다', () => {
  assert.equal(shouldCloseBySwipe(10, 5), false)
  assert.equal(shouldCloseBySwipe(40, 500), false)
  assert.equal(shouldCloseBySwipe(0, 0), false)
})
