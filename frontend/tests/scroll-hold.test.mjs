import assert from 'node:assert/strict'
import test from 'node:test'
import { heldHeight } from '../src/utils/scrollHold.ts'

const base = { scrollY: 194, viewportHeight: 950, documentHeight: 1700, boxHeight: 1500 }

test('heldHeight: 지금 자리에서 화면 끝까지 필요한 만큼만 상자 높이를 잡는다', () => {
  // 상자 밖(상단바·꼬리말)이 200 이면 194 + 950 - 200
  assert.equal(heldHeight(base), 944)
})

test('heldHeight: 위로 올리면 필요한 높이가 줄고, 맨 위에서는 잡지 않는다', () => {
  assert.equal(heldHeight({ ...base, scrollY: 100 }), 850)
  assert.equal(heldHeight({ ...base, scrollY: 0 }), 0)
  assert.equal(heldHeight({ ...base, scrollY: -30 }), 0)
})

test('heldHeight: 상자 높이가 달라도 상자 밖 높이가 같으면 값이 같다', () => {
  assert.equal(heldHeight({ ...base, documentHeight: 1144, boxHeight: 944 }), 944)
})
