import assert from 'node:assert/strict'
import test from 'node:test'
import { buildGrass, grassTotal, previousEnd, shiftWeeks } from '../src/features/progress/grass.ts'

test('잔디는 오늘이 든 주에서 끝나고, 오늘 뒤의 칸은 비운다', () => {
  // 2026-12-23 은 수요일
  const weeks = buildGrass([], '2026-12-23', 2)
  assert.equal(weeks.length, 2)
  assert.equal(weeks[0].days[0].date, '2026-12-13')
  assert.deepEqual(
    weeks[1].days.map((day) => day?.date ?? null),
    ['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23', null, null, null],
  )
})

test('하루 건수가 많을수록 단계가 오르고 4건부터는 같은 단계다', () => {
  const dates = ['20', '21', '21', '22', '22', '22', ...Array(6).fill('23')].map(
    (day) => `2026-12-${day}`,
  )
  const [week] = buildGrass(dates, '2026-12-23', 1)
  assert.deepEqual(
    week.days.slice(0, 4).map((day) => [day.count, day.level]),
    [
      [1, 1],
      [2, 2],
      [3, 3],
      [6, 4],
    ],
  )
})

test('기간 밖의 기록은 세지 않는다', () => {
  assert.equal(grassTotal(buildGrass(['2026-12-01', '2026-12-22'], '2026-12-23', 1)), 1)
})

test('달 이름은 달이 바뀌는 주에만 붙고, 한두 주만 걸친 첫 달은 뺀다', () => {
  const labels = buildGrass([], '2027-01-20', 8).map((week) => week.label)
  assert.deepEqual(labels, ['', '12월', '', '', '', '1월', '', ''])
})

test('기간 옮기기', () => {
  assert.equal(shiftWeeks('2026-12-23', -26), '2026-06-24')
  assert.equal(shiftWeeks('2026-06-24', 26), '2026-12-23')
})

test('이전 기간은 지금 기간 바로 앞날에서 끝나 빠지는 날이 없다', () => {
  // 2026-12-23(수)에 끝나는 기간의 첫 칸은 2026-06-28(일)이다
  const current = buildGrass([], '2026-12-23')
  assert.equal(current[0].days[0].date, '2026-06-28')
  const end = previousEnd(current, '2026-12-23')
  assert.equal(end, '2026-06-27')
  assert.equal(grassTotal(buildGrass(['2026-06-25', '2026-06-27'], end)), 2)
  // 다시 다음으로 가도 이어진다
  assert.equal(buildGrass([], shiftWeeks(end, 26))[0].days[0].date, '2026-06-28')
})
