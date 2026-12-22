import assert from 'node:assert/strict'
import test from 'node:test'
import {
  cylinderRadius,
  facing,
  nearestTurn,
  nextTurn,
  prevTurn,
  snapTurn,
  wrapIndex,
} from '../src/features/welcome/utils/cylinder.ts'

test('실린더: 카드가 많을수록 반지름이 커지고 겹치지 않는다', () => {
  assert.ok(cylinderRadius(300, 9) > cylinderRadius(300, 6))
  const r = cylinderRadius(300, 9, 36)
  const chord = 2 * r * Math.tan(Math.PI / 9)
  assert.ok(chord >= 300 + 36 - 1)
})

test('실린더: 정면 카드는 1, 뒤 카드는 0 에 가깝고, 화면에는 앞의 5장만 남는다', () => {
  assert.ok(Math.abs(facing(0, 0, 8) - 1) < 1e-9)
  assert.ok(Math.abs(facing(0, 4, 8)) < 1e-9)
  const front = Array.from({ length: 9 }, (_, i) => facing(0, i, 9)).filter((f) => f > 0.5)
  assert.equal(front.length, 5)
})

test('카드 번호: 넘긴 칸 수를 0~n-1 로 접는다(뒤로 넘겨도)', () => {
  assert.equal(wrapIndex(0, 9), 0)
  assert.equal(wrapIndex(9, 9), 0)
  assert.equal(wrapIndex(-1, 9), 8)
  assert.equal(wrapIndex(-10, 9), 8)
})

test('옆 카드·Home·End: 가까운 방향으로 돌고 먼 길로 되감지 않는다', () => {
  assert.equal(nearestTurn(0, 2, 9), 2)
  assert.equal(nearestTurn(0, 8, 9), -1)
  assert.equal(nearestTurn(8, 0, 9), 9)
  for (let turn = -20; turn <= 20; turn += 1) {
    for (let i = 0; i < 9; i += 1) {
      const next = nearestTurn(turn, i, 9)
      assert.equal(wrapIndex(next, 9), i)
      assert.ok(Math.abs(next - turn) <= 4)
    }
  }
})

test('끌어서 놓기: 왼쪽으로 끌면 다음 카드, 짧게 끌면 제자리, 멀리 끌면 여러 칸', () => {
  assert.equal(snapTurn(0, -10, 9), 0)
  assert.equal(snapTurn(0, -50, 9), 1)
  assert.equal(snapTurn(0, 50, 9), -1)
  // 한 칸 40deg = 약 143px
  assert.equal(snapTurn(3, -290, 9), 5)
  assert.equal(snapTurn(3, 143, 9), 2)
})

test('저절로 흐르던 중간에 넘겨도 카드가 정면에 맞춰 선다', () => {
  assert.equal(nextTurn(2.3), 3)
  assert.equal(prevTurn(2.3), 2)
  assert.equal(nextTurn(2), 3)
  assert.equal(prevTurn(2), 1)
  assert.equal(nearestTurn(2.3, 8, 9), -1)
  for (const dx of [-300, -50, -10, 10, 50, 300]) {
    const turn = snapTurn(2.3, dx, 9)
    assert.ok(Number.isInteger(turn))
    if (dx <= -40) assert.ok(turn > 2.3)
    if (dx >= 40) assert.ok(turn < 2.3)
  }
})
