import assert from 'node:assert/strict'
import test from 'node:test'
import { differenceRows, radarRows } from '../src/features/jobCompare/requirementCompare.ts'

const stats = (...items) => ({
  jobRoleId: 1,
  jobRoleName: '직무',
  postingCount: 10,
  items: items.map(([competencyId, ratio]) => ({
    competencyId,
    name: `역량${competencyId}`,
    postingCount: ratio / 10,
    ratio,
  })),
})
const a = stats([1, 90], [2, 50], [3, 10])
const b = stats([1, 80], [2, 50], [4, 70])

test('레이더 축은 어느 한쪽에서라도 많이 요구하는 순이고, 한쪽에만 있으면 다른 쪽은 0', () => {
  assert.deepEqual(
    radarRows(a, b).map((r) => [r.competencyId, r.a, r.b]),
    [
      [1, 90, 80],
      [4, 0, 70],
      [2, 50, 50],
      [3, 10, 0],
    ],
  )
  assert.equal(radarRows(a, b, 2).length, 2)
})

test('차이 한눈에는 차이가 큰 순이고, 같은 역량은 뺀다', () => {
  assert.deepEqual(
    differenceRows(a, b).map((r) => r.competencyId),
    [4, 1, 3],
  )
})
