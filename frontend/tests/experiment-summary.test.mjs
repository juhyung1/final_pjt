import assert from 'node:assert/strict'
import test from 'node:test'
import { experimentSummary } from '../src/utils/experimentSummary.ts'

const item = (status, extra = {}) => ({
  status,
  budgetMinutes: 45,
  expectedOutput: '통과하는 테스트 5개',
  stopReason: null,
  ...extra,
})

test('계획은 시간·결과물·수정 안내를 한 줄로 이어 쓴다', () => {
  assert.equal(
    experimentSummary(item('PLANNED')),
    '45분 · 통과하는 테스트 5개 · 계획 중일 때만 수정할 수 있어요',
  )
})

test('진행 중은 회고를 저장하면 완료된다는 안내가 붙는다', () => {
  assert.equal(
    experimentSummary(
      item('IN_PROGRESS', { budgetMinutes: 60, expectedOutput: '동작하는 API 1개' }),
    ),
    '60분 · 동작하는 API 1개 · 회고를 저장하면 완료돼요',
  )
})

test('완료·중단은 상태 안내를 쓰고 중단 이유가 있으면 앞에 붙인다', () => {
  assert.equal(
    experimentSummary(item('COMPLETED')),
    '회고 저장 완료 · 완료한 회고는 수정할 수 없어요',
  )
  assert.equal(
    experimentSummary(item('STOPPED', { stopReason: '시간이 부족했어요' })),
    '중단 이유: 시간이 부족했어요 · 다시 시작할 수 없어요',
  )
  assert.equal(experimentSummary(item('STOPPED')), '다시 시작할 수 없어요')
})

test('시간과 결과물이 없으면 그 조각만 뺀다', () => {
  assert.equal(
    experimentSummary(item('PLANNED', { budgetMinutes: null, expectedOutput: '' })),
    '계획 중일 때만 수정할 수 있어요',
  )
})
