import assert from 'node:assert/strict'
import test from 'node:test'
import { coversControl, shouldShowScrollHint } from '../src/utils/scrollHint.ts'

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

test('coversControl: 표시 자리 어느 한 곳에라도 조작 요소가 깔리면 참', () => {
  // closest 가 조작 요소를 찾는지만 흉내 낸 요소
  const control = { closest: () => ({}) }
  const plain = { closest: () => null }
  assert.equal(
    coversControl(100, 700, 16, () => plain),
    false,
  )
  assert.equal(
    coversControl(100, 700, 16, () => null),
    false,
  )
  // 가운데는 비었고 오른쪽 가장자리에만 링크가 걸린 경우
  assert.equal(
    coversControl(100, 700, 16, (x) => (x > 100 ? control : plain)),
    true,
  )
})
