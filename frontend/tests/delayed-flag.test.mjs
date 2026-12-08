import assert from 'node:assert/strict'
import test from 'node:test'
import { delayedFlagPlan, LOADING_INDICATOR_DELAY } from '../src/utils/delayedFlag.ts'

test('delayedFlagPlan: 끝나면 타이머 없이 바로 꺼진다', () => {
  assert.deepEqual(delayedFlagPlan(false, 300), { value: false, wait: null })
})

test('delayedFlagPlan: 시작하면 지연 뒤에 켜진다(처음엔 꺼져 있다)', () => {
  assert.deepEqual(delayedFlagPlan(true, 300), { value: false, wait: 300 })
  assert.equal(LOADING_INDICATOR_DELAY, 300)
})

test('delayedFlagPlan: 지연 0 이하면 바로 켜진다', () => {
  assert.deepEqual(delayedFlagPlan(true, 0), { value: true, wait: null })
  assert.deepEqual(delayedFlagPlan(true, -5), { value: true, wait: null })
})
