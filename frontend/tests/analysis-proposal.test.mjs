import assert from 'node:assert/strict'
import test from 'node:test'
import { proposalRoleId } from '../src/utils/analysisProposal.ts'

const score = (jobRoleId, experienceScore, preferenceScore, quadrant, plottable = true) => ({
  jobRoleId,
  jobRoleName: `직무${jobRoleId}`,
  experienceScore,
  preferenceScore,
  evidenceCount: 1,
  preferenceDays: 2,
  quadrant,
  holdReason: null,
  plottable,
})

test('근거 패널로 보던 직무가 있으면 그 직무를 넘긴다', () => {
  const scores = [score(1, 70, 70, 'NEXT_CANDIDATE'), score(2, 30, 30, 'LOW_PRIORITY')]
  assert.equal(proposalRoleId(scores, 2), 2)
})

test('고른 직무가 없으면 다음 후보 중 점수 합이 큰 직무를 넘긴다', () => {
  const scores = [
    score(1, 60, 60, 'NEXT_CANDIDATE'),
    score(2, 90, 20, 'CHECK_PREFERENCE'),
    score(3, 80, 70, 'NEXT_CANDIDATE'),
  ]
  assert.equal(proposalRoleId(scores, null), 3)
})

test('다음 후보가 없으면 찍힌 직무 중 점수 합이 큰 직무, 모두 보류면 첫 직무', () => {
  assert.equal(
    proposalRoleId([score(1, 30, 20, 'LOW_PRIORITY'), score(2, 80, 20, 'CHECK_PREFERENCE')], null),
    2,
  )
  assert.equal(
    proposalRoleId([score(5, null, null, null, false), score(6, null, null, null, false)], null),
    5,
  )
  assert.equal(proposalRoleId([], null), null)
})

test('목록에 없는 직무 id 는 무시한다', () => {
  assert.equal(proposalRoleId([score(1, 50, 50, 'NEXT_CANDIDATE')], 99), 1)
})
