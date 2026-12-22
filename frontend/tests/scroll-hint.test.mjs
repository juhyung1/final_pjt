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

test('shouldShowScrollHint: 끝까지 내려오면 남은 길이가 짧은 화면에서도 사라진다', () => {
  // 내릴 곳이 50px 뿐인 화면: 끝(50)에 닿으면 80px 를 넘지 않았어도 숨긴다
  assert.equal(shouldShowScrollHint(0, 800, 850), true)
  assert.equal(shouldShowScrollHint(20, 800, 850), true)
  assert.equal(shouldShowScrollHint(50, 800, 850), false)
  // 화면 배율 때문에 끝에서 1px 안팎이 남아도 끝으로 본다
  assert.equal(shouldShowScrollHint(48.6, 800, 850), false)
})
