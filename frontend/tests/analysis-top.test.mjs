import assert from 'node:assert/strict'
import test from 'node:test'
import { topRoleId } from '../src/utils/analysisTop.ts'

const score = (jobRoleId, e, p, quadrant, plottable = true) => ({
  jobRoleId,
  jobRoleName: `직무${jobRoleId}`,
  experienceScore: e,
  preferenceScore: p,
  evidenceCount: 1,
  preferenceDays: 1,
  quadrant,
  holdReason: null,
  plottable,
})

test('topRoleId: 둘 다 높은 칸에서 두 점수의 합이 가장 큰 직무', () => {
  const scores = [
    score(1, 70, 60, 'NEXT_CANDIDATE'),
    score(2, 90, 80, 'NEXT_CANDIDATE'),
    score(3, 99, 99, 'CHECK_PREFERENCE'),
  ]
  assert.equal(topRoleId(scores), 2)
})

test('topRoleId: 합이 같으면 앞의 직무, 후보가 없거나 보류뿐이면 null', () => {
  assert.equal(topRoleId([score(1, 60, 60, 'NEXT_CANDIDATE'), score(2, 70, 50, 'NEXT_CANDIDATE')]), 1)
  assert.equal(topRoleId([score(1, 20, 20, 'LOW_PRIORITY')]), null)
  assert.equal(topRoleId([score(1, null, null, null, false)]), null)
  assert.equal(topRoleId([]), null)
})
