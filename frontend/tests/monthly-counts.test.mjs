import assert from 'node:assert/strict'
import test from 'node:test'
import { monthlyCounts, monthSpan } from '../src/utils/monthlyCounts.ts'

test('오늘이 든 달까지 6개월을 세고 해가 바뀌어도 이어진다', () => {
  const months = monthlyCounts(
    ['2026-12-10T09:00:00', '2027-02-01', '2027-02-28T23:59:59', null, undefined],
    '2027-02-15',
  )
  assert.deepEqual(
    months.map((item) => [item.month, item.label, item.count]),
    [
      ['2026-09', '9월', 0],
      ['2026-10', '10월', 0],
      ['2026-11', '11월', 0],
      ['2026-12', '12월', 1],
      ['2027-01', '1월', 0],
      ['2027-02', '2월', 2],
    ],
  )
})

test('기간 밖 날짜는 세지 않는다', () => {
  const months = monthlyCounts(['2025-12-01', '2026-06-30'], '2026-12-23')
  assert.equal(
    months.reduce((sum, item) => sum + item.count, 0),
    0,
  )
})

test('26주가 일곱 달에 걸치면 막대도 일곱 개라 첫 달의 기록이 빠지지 않는다', () => {
  assert.equal(monthSpan('2026-06-28', '2026-12-24'), 7)
  assert.equal(monthSpan('2026-06-07', '2026-11-30'), 6)
  assert.equal(monthSpan('2026-12-20', '2027-01-03'), 2)
  const months = monthlyCounts(['2026-06-28', '2026-12-24'], '2026-12-24', 7)
  assert.deepEqual(
    months.map((item) => item.count),
    [1, 0, 0, 0, 0, 0, 1],
  )
})
