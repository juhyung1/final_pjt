import assert from 'node:assert/strict'
import test from 'node:test'
import { stageIndexAt } from '../src/utils/aiWaitStages.ts'

test('stageIndexAt: 3초 전에는 보이지 않는다(-1)', () => {
  assert.equal(stageIndexAt(0, 3), -1)
  assert.equal(stageIndexAt(2999, 3), -1)
})

test('stageIndexAt: 3초에 첫 단계, 이후 4초마다 한 칸', () => {
  assert.equal(stageIndexAt(3000, 3), 0)
  assert.equal(stageIndexAt(6999, 3), 0)
  assert.equal(stageIndexAt(7000, 3), 1)
  assert.equal(stageIndexAt(11000, 3), 2)
})

test('stageIndexAt: 마지막 단계에서 멈추고, 단계가 없으면 -1', () => {
  assert.equal(stageIndexAt(999999, 3), 2)
  assert.equal(stageIndexAt(5000, 0), -1)
})
