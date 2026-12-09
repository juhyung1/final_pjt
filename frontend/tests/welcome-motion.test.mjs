import assert from 'node:assert/strict'
import test from 'node:test'
import { FULL_POLYGON, geniePolygon, genieScale } from '../src/features/welcome/utils/genie.ts'
import { cylinderRadius, facing, frontIndex, scrollAngle } from '../src/features/welcome/utils/cylinder.ts'

const OPTIONS = { slotX: 0.3, slotW: 0.05, rows: 8 }

function points(polygon) {
  return polygon
    .replace('polygon(', '')
    .replace(')', '')
    .split(', ')
    .map((pair) => pair.split(' ').map((v) => parseFloat(v)))
}

test('지니: 진행도 0 이면 원래 사각형이다', () => {
  assert.equal(geniePolygon(0, OPTIONS), FULL_POLYGON)
  assert.equal(genieScale(0), 1)
})

test('지니: 끝에서는 독 칸 위치로 모이고 높이가 0 이다', () => {
  const pts = points(geniePolygon(1, OPTIONS))
  for (const [x, y] of pts) {
    assert.ok(Math.abs(y - 100) < 0.01)
    assert.ok(Math.abs(x - 30) <= 2.6)
  }
})

test('지니: 중간에는 아래가 위보다 좁은 깔때기다', () => {
  const pts = points(geniePolygon(0.6, OPTIONS))
  const half = pts.length / 2
  const left = pts.slice(0, half)
  const right = pts.slice(half).reverse()
  const widthTop = right[0][0] - left[0][0]
  const widthBottom = right[half - 1][0] - left[half - 1][0]
  assert.ok(widthBottom < widthTop)
  assert.ok(left[0][1] > 0)
})

test('실린더: 카드가 많을수록 반지름이 커지고 겹치지 않는다', () => {
  assert.ok(cylinderRadius(300, 9) > cylinderRadius(300, 6))
  const r = cylinderRadius(300, 9, 36)
  const chord = 2 * r * Math.tan(Math.PI / 9)
  assert.ok(chord >= 300 + 36 - 1)
})

test('실린더: 정면 카드는 1, 뒤 카드는 0 에 가깝다', () => {
  assert.ok(Math.abs(facing(0, 0, 8) - 1) < 1e-9)
  assert.ok(Math.abs(facing(0, 4, 8)) < 1e-9)
})

test('실린더: 스크롤 끝에서 마지막 카드가 정면이다', () => {
  assert.equal(frontIndex(scrollAngle(0, 9), 9), 0)
  assert.equal(frontIndex(scrollAngle(1, 9), 9), 8)
})
