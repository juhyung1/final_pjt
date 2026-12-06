import assert from 'node:assert/strict'
import test from 'node:test'
import { EXAMPLE_EXPERIENCES, EXAMPLE_POINTS, exampleMap } from '../src/features/landing/mapData.ts'

test('예시 경험·시점마다 지도 점이 3개이고 가장 가까운 직무 점만 크다', () => {
  for (let e = 0; e < EXAMPLE_EXPERIENCES.length; e++) {
    for (let p = 0; p < EXAMPLE_POINTS.length; p++) {
      const { layout, role } = exampleMap(e, p)
      assert.equal(layout.points.length, 3)
      const big = layout.points.filter((pt) => pt.halo === 32)
      assert.deepEqual(
        big.map((pt) => pt.label),
        [role],
      )
    }
  }
})

test('고르는 값이 바뀌면 점 위치도 바뀐다', () => {
  const a = exampleMap(0, 0).layout.points[1]
  const b = exampleMap(1, 0).layout.points[1]
  assert.notDeepEqual([a.x, a.y], [b.x, b.y])
  assert.equal(exampleMap(0, 0).role, '백엔드')
  assert.equal(exampleMap(0, 1).role, 'QA')
})

test('점은 모두 그림 영역 안에 있다', () => {
  for (const e of [0, 1]) {
    for (const p of [0, 1]) {
      const { layout } = exampleMap(e, p)
      const { x, y, w, h } = layout.plot
      for (const pt of layout.points) {
        assert.ok(
          pt.x >= x && pt.x <= x + w && pt.y >= y && pt.y <= y + h,
          `${pt.label} ${pt.x},${pt.y}`,
        )
      }
    }
  }
})
