import assert from 'node:assert/strict'
import test from 'node:test'
import { formatShortRange, monthDayOf } from '../src/utils/shortDate.ts'

test('날짜·시각 값은 월/일로 줄고 값이 없으면 빈 문자열이다', () => {
  assert.equal(monthDayOf('2026-12-02T21:00:00'), '12/02')
  assert.equal(monthDayOf('2026-12-21'), '12/21')
  assert.equal(monthDayOf(null), '')
  assert.equal(monthDayOf(undefined), '')
})

test('챌린지 기간은 "12/01 - 12/21" 모양이다', () => {
  assert.equal(formatShortRange('2026-12-01', '2026-12-21'), '12/01 - 12/21')
})
