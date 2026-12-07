import assert from 'node:assert/strict'
import test from 'node:test'
import { countUpValue, easeOutCubic } from '../src/utils/countUp.ts'

test('easeOutCubic: 0 에서 1 로 가고 범위를 벗어나지 않는다', () => {
  assert.equal(easeOutCubic(0), 0)
  assert.equal(easeOutCubic(1), 1)
  assert.equal(easeOutCubic(-3), 0)
  assert.equal(easeOutCubic(5), 1)
})

test('easeOutCubic: 처음이 빠르고 끝이 느리다(되튐 없음)', () => {
  assert.ok(easeOutCubic(0.5) > 0.5)
  let prev = 0
  for (let t = 0.1; t <= 1; t += 0.1) {
    const v = easeOutCubic(t)
    assert.ok(v >= prev && v <= 1)
    prev = v
  }
})

test('countUpValue: 시작 값에서 출발해 정확히 목표로 끝난다', () => {
  assert.equal(countUpValue(0, 80, 0, 400), 0)
  assert.equal(countUpValue(0, 80, 400, 400), 80)
  assert.equal(countUpValue(0, 80, 9999, 400), 80)
  assert.ok(countUpValue(0, 80, 100, 400) > 0)
})

test('countUpValue: 내려가는 값과 길이 0 도 처리한다', () => {
  assert.ok(countUpValue(80, 20, 200, 400) < 80)
  assert.equal(countUpValue(80, 20, 0, 0), 20)
})
