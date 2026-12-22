import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildActivityPoints,
  buildPreferencePoints,
  dateLabel,
  plotPoints,
  yMaxOf,
} from '../src/features/progress/points.ts'

test('날짜 라벨은 월·일을 숫자로 읽기 좋게 바꾼다', () => {
  assert.equal(dateLabel('2026-12-04'), '12월 4일')
  assert.equal(dateLabel('2026-01-11'), '1월 11일')
  assert.equal(dateLabel('오늘'), '오늘')
})

test('활동 기록은 날짜별 누적 건수를 오래된 날부터 센다', () => {
  const points = buildActivityPoints(['2026-12-11', '2026-12-04', '2026-12-11', '2026-12-17'])
  assert.deepEqual(
    points.map((p) => [p.date, p.value, p.count]),
    [
      ['2026-12-04', 1, 1],
      ['2026-12-11', 3, 2],
      ['2026-12-17', 4, 1],
    ],
  )
})

test('점이 많으면 최근 limit 개만 남기되 누적 건수는 앞의 기록까지 센다', () => {
  const dates = Array.from({ length: 8 }, (_, i) => `2026-12-0${i + 1}`)
  const points = buildActivityPoints(dates, 3)
  assert.deepEqual(
    points.map((p) => p.value),
    [6, 7, 8],
  )
})

test('작업 선호는 날짜별 평균이고 점수 없는 체크아웃은 뺀다', () => {
  const points = buildPreferencePoints([
    { doneDate: '2026-12-03', retryIntent: 5 },
    { doneDate: '2026-12-03', retryIntent: 4 },
    { doneDate: '2026-12-03', retryIntent: null },
    { doneDate: '2026-12-05', retryIntent: 2 },
  ])
  assert.deepEqual(
    points.map((p) => [p.date, p.value, p.count]),
    [
      ['2026-12-03', 4.5, 2],
      ['2026-12-05', 2, 1],
    ],
  )
})

test('세로 눈금은 5 이상이고 5 의 배수로 올린다', () => {
  assert.equal(yMaxOf([]), 5)
  assert.equal(yMaxOf([{ date: 'a', label: 'a', value: 4, count: 1 }]), 5)
  assert.equal(yMaxOf([{ date: 'a', label: 'a', value: 12, count: 1 }]), 15)
})

test('점 좌표는 Figma 그래프 안에 놓인다', () => {
  const [a, b, c] = plotPoints(
    [
      { date: 'a', label: 'a', value: 1, count: 1 },
      { date: 'b', label: 'b', value: 2, count: 1 },
      { date: 'c', label: 'c', value: 4, count: 1 },
    ],
    5,
  )
  assert.equal(Math.round(a.x * 10) / 10, 93.2)
  assert.equal(Math.round(c.x * 10) / 10, 770.6)
  assert.equal(Math.round(a.y * 10) / 10, 356.4)
  assert.equal(Math.round(b.y * 10) / 10, 293.8)
  const [only] = plotPoints([{ date: 'a', label: 'a', value: 5, count: 1 }], 5)
  assert.equal(Math.round(only.x), 432)
  assert.equal(only.y, 106)
})
