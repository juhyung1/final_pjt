import assert from 'node:assert/strict'
import test from 'node:test'
import { rangePreset, singlePreset, toDateText } from '../src/utils/datePresets.ts'

// 2026-12-08 은 화요일이다(월요일은 12-07).
const TUE = new Date(2026, 11, 8, 23, 59)

test('toDateText: 현지 시간 기준(자정 직전도 같은 날)', () => {
  assert.equal(toDateText(new Date(2026, 0, 5, 0, 0)), '2026-01-05')
  assert.equal(toDateText(new Date(2026, 11, 31, 23, 59)), '2026-12-31')
})

test('rangePreset today / thisWeek(월요일 시작) / thisMonth', () => {
  assert.deepEqual(rangePreset('today', TUE), { from: '2026-12-08', to: '2026-12-08' })
  assert.deepEqual(rangePreset('thisWeek', TUE), { from: '2026-12-07', to: '2026-12-13' })
  assert.deepEqual(rangePreset('thisMonth', TUE), { from: '2026-12-01', to: '2026-12-31' })
})

test('rangePreset thisWeek: 일요일은 그 주의 마지막 날, 월요일은 첫 날', () => {
  assert.deepEqual(rangePreset('thisWeek', new Date(2026, 11, 13)), {
    from: '2026-12-07',
    to: '2026-12-13',
  })
  assert.deepEqual(rangePreset('thisWeek', new Date(2026, 11, 7)), {
    from: '2026-12-07',
    to: '2026-12-13',
  })
})

test('rangePreset last3Months: 3개월 전 같은 날, 없는 날이면 말일, 해를 넘김', () => {
  assert.deepEqual(rangePreset('last3Months', TUE), { from: '2026-09-08', to: '2026-12-08' })
  assert.deepEqual(rangePreset('last3Months', new Date(2026, 4, 31)), {
    from: '2026-02-28',
    to: '2026-05-31',
  })
  assert.deepEqual(rangePreset('last3Months', new Date(2026, 1, 10)), {
    from: '2025-11-10',
    to: '2026-02-10',
  })
})

test('rangePreset maxDate: 끝 날짜를 자르고 시작이 끝을 넘지 않게 한다', () => {
  assert.deepEqual(rangePreset('thisWeek', TUE, '2026-12-08'), {
    from: '2026-12-07',
    to: '2026-12-08',
  })
  assert.deepEqual(rangePreset('thisMonth', TUE, '2026-12-08'), {
    from: '2026-12-01',
    to: '2026-12-08',
  })
})

test('singlePreset: 오늘·내일·다음 주 월요일(월말·연말 넘김)', () => {
  assert.equal(singlePreset('today', TUE), '2026-12-08')
  assert.equal(singlePreset('tomorrow', TUE), '2026-12-09')
  assert.equal(singlePreset('nextMonday', TUE), '2026-12-14')
  assert.equal(singlePreset('tomorrow', new Date(2026, 11, 31)), '2027-01-01')
  assert.equal(singlePreset('nextMonday', new Date(2026, 11, 28)), '2027-01-04')
})
