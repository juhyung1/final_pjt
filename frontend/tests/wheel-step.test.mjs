import assert from 'node:assert/strict'
import test from 'node:test'
import { createWheelStep } from '../src/utils/wheelStep.ts'

// 휠로 달 넘기기의 계산. 화면 동작은 e2e/date-picker-wheel.spec.ts 가 본다.

/** 16ms 마다(gap 을 주면 그 간격으로) 굴렸을 때 넘어간 칸들 */
function roll(deltas, { gap = 16, deltaMode = 0 } = {}) {
  const step = createWheelStep()
  return deltas.map((deltaY, i) => step({ deltaY, deltaMode, timeStamp: i * gap }))
}

test('마우스 휠 한 칸에 한 달씩, 위는 이전 달 아래는 다음 달이다', () => {
  assert.deepEqual(roll([-100, -100, 100], { gap: 200 }), [-1, -1, 1])
})

test('화면 배율이 커서 한 칸이 작게 오거나, 줄 단위로 와도 한 달이다', () => {
  assert.deepEqual(roll([-66.7, 66.7], { gap: 200 }), [-1, 1])
  assert.deepEqual(roll([-100 / 3, 100 / 3], { gap: 200 }), [-1, 1])
  assert.deepEqual(roll([-3, 3], { gap: 200, deltaMode: 1 }), [-1, 1])
})

test('터치패드의 작은 움직임은 모아서 한 달로 친다', () => {
  assert.deepEqual(roll([12, 12, 12, 12]), [0, 0, 1, 0])
})

test('손을 뗀 뒤 이어지는 이벤트로 몇 달씩 지나가지 않는다', () => {
  assert.equal(roll(Array(30).fill(60)).filter(Boolean).length, 5)
})

test('방향을 바꾸면 모아 둔 양을 버리고, 가로 스크롤만으로는 넘기지 않는다', () => {
  assert.deepEqual(roll([20, -20, -20]), [0, 0, -1])
  assert.deepEqual(roll([0, 0], { gap: 200 }), [0, 0])
})
