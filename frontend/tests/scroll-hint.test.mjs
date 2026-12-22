import assert from 'node:assert/strict'
import test from 'node:test'
import { nextStop, shouldShowScrollHint } from '../src/utils/scrollHint.ts'

// 인자: 마지막 본문의 아래끝, 보이는 아래끝(둘 다 화면 위 기준), 더 내려갈 수 있는 거리

test('shouldShowScrollHint: 본문이 화면 아래로 더 있으면 스크롤 위치와 상관없이 보인다', () => {
  assert.equal(shouldShowScrollHint(2000, 800, 1400), true)
  // 1,000px 넘게 내려온 뒤에도 본문이 남아 있으면 보인다
  assert.equal(shouldShowScrollHint(900, 800, 300), true)
})

test('shouldShowScrollHint: 마지막 본문이 화면에 들어오면 푸터가 남아 있어도 숨긴다', () => {
  assert.equal(shouldShowScrollHint(800, 800, 600), false)
  assert.equal(shouldShowScrollHint(500, 800, 600), false)
  // 8px 안의 얇은 여백·소수 픽셀은 다 본 것으로 본다
  assert.equal(shouldShowScrollHint(808, 800, 600), false)
  assert.equal(shouldShowScrollHint(809, 800, 600), true)
})

test('shouldShowScrollHint: 탭바에 가린 본문은 아직 못 본 것이다', () => {
  // 화면 844 에서 탭바 64 를 뺀 780 아래에 본문이 30px 남았다
  assert.equal(shouldShowScrollHint(810, 780, 100), true)
  assert.equal(shouldShowScrollHint(810, 844, 100), false)
})

test('shouldShowScrollHint: 더 내려갈 곳이 없거나 화면 높이를 모르면 보이지 않는다', () => {
  assert.equal(shouldShowScrollHint(900, 800, 0), false)
  assert.equal(shouldShowScrollHint(900, 800, 1.4), false)
  assert.equal(shouldShowScrollHint(900, 0, 2000), false)
})

test('nextStop: 첫 화면은 아직 도착하지 않은 첫 구간을 고른다', () => {
  assert.equal(nextStop([-100, 500, 1200], 800), 1)
  assert.equal(nextStop([-900, -100], 800), -1)
})
