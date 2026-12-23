import assert from 'node:assert/strict'
import test from 'node:test'
import { experimentSummary } from '../src/utils/experimentSummary.ts'

const item = (status, extra = {}) => ({
  status,
  budgetMinutes: 45,
  expectedOutput: '통과하는 테스트 5개',
  stopReason: null,
  retrospective: null,
  ...extra,
})

test('계획·진행 중은 시간과 결과물만 적고 안내 문장은 붙이지 않는다', () => {
  assert.equal(experimentSummary(item('PLANNED')), '45분 · 결과물: 통과하는 테스트 5개')
  assert.equal(
    experimentSummary(
      item('IN_PROGRESS', { budgetMinutes: 60, expectedOutput: '동작하는 API 1개' }),
    ),
    '60분 · 결과물: 동작하는 API 1개',
  )
})

test('완료는 회고 저장일, 중단은 이유를 적는다', () => {
  assert.equal(
    experimentSummary(item('COMPLETED', { retrospective: { createdAt: '2026-12-10T21:30:00' } })),
    '12/10 회고 작성',
  )
  assert.equal(experimentSummary(item('COMPLETED')), '회고 작성')
  assert.equal(
    experimentSummary(item('STOPPED', { stopReason: '시간이 부족했어요' })),
    '이유: 시간이 부족했어요',
  )
  assert.equal(experimentSummary(item('STOPPED')), '')
})

test('시간과 결과물이 없으면 그 조각만 뺀다', () => {
  assert.equal(
    experimentSummary(item('PLANNED', { budgetMinutes: null, expectedOutput: '' })),
    '',
  )
})
