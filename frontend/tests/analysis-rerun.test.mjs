import assert from 'node:assert/strict'
import test from 'node:test'
import {
  WIDE_PERIOD_DAYS,
  canWiden,
  hasNoPlottable,
  periodNote,
  rerunPeriod,
} from '../src/utils/analysisRerun.ts'

const TODAY = '2026-12-12'
const score = (plottable) => ({ jobRoleId: 1, plottable })

test('다시 분석은 직전 분석의 기간으로 시작한다', () => {
  const last = { periodStart: '2026-11-12', periodEnd: '2026-12-11' }
  assert.deepEqual(rerunPeriod({ ...last, id: 14, status: 'STALE' }, TODAY), last)
})

test('직전 분석이 없거나 기간을 쓸 수 없으면 최근 14일 기본값이다', () => {
  for (const last of [null, undefined, { periodStart: '', periodEnd: '' }]) {
    const period = rerunPeriod(last, TODAY)
    assert.match(period.periodStart, /^\d{4}-\d{2}-\d{2}$/)
    assert.match(period.periodEnd, /^\d{4}-\d{2}-\d{2}$/)
  }
  // 오늘 이후로 끝나는 기간은 서버가 거절하므로 기본값으로 돌린다.
  const future = rerunPeriod({ periodStart: '2027-01-01', periodEnd: '2027-01-10' }, TODAY)
  assert.notEqual(future.periodStart, '2027-01-01')
})

test('쓸 기간을 한 줄로 알려 준다', () => {
  const period = { periodStart: '2026-11-28', periodEnd: '2026-12-11' }
  assert.equal(periodNote(period), '2026-11-28 ~ 2026-12-11 기간으로 다시 분석해요')
  assert.equal(periodNote({ periodStart: '', periodEnd: '' }), '')
})

test('찍을 수 있는 직무가 하나도 없을 때만 넓혀 보기를 권한다', () => {
  assert.equal(hasNoPlottable([score(false), score(false)]), true)
  assert.equal(hasNoPlottable([score(false), score(true)]), false)
  assert.equal(hasNoPlottable([]), false)
})

test('이미 오늘까지 30일 이상이면 넓혀 보기를 권하지 않는다', () => {
  assert.equal(WIDE_PERIOD_DAYS, 30)
  assert.equal(canWiden({ periodStart: '2026-11-28', periodEnd: '2026-12-11' }, TODAY), true)
  assert.equal(canWiden({ periodStart: '2026-11-13', periodEnd: '2026-12-12' }, TODAY), false)
  assert.equal(canWiden({ periodStart: '2026-10-01', periodEnd: '2026-12-12' }, TODAY), false)
  assert.equal(canWiden({ periodStart: '2026-10-01', periodEnd: '2026-11-30' }, TODAY), true)
})
