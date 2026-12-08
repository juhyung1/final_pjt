import assert from 'node:assert/strict'
import test from 'node:test'
import { counterAnnouncement, counterState } from '../src/utils/charCounter.ts'

test('counterState: 90% 미만 normal, 90% 이상 warn, 초과 over', () => {
  assert.equal(counterState(0, 1000), 'normal')
  assert.equal(counterState(899, 1000), 'normal')
  assert.equal(counterState(900, 1000), 'warn')
  assert.equal(counterState(1000, 1000), 'warn')
  assert.equal(counterState(1001, 1000), 'over')
  assert.equal(counterState(5, 0), 'normal')
})

test('counterAnnouncement: 주의·초과일 때만 문구가 있다', () => {
  assert.equal(counterAnnouncement(100, 1000), '')
  assert.equal(counterAnnouncement(950, 1000), '50자 남았어요')
  assert.equal(counterAnnouncement(1003, 1000), '3자 넘었어요')
})
