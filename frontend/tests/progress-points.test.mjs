import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildActivityPoints,
  buildPreferencePoints,
  CHART,
  CHART_COMPACT,
  dateLabel,
  plotPoints,
  stepPath,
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

const at = (dates, box = CHART) =>
  plotPoints(
    dates.map((date, i) => ({ date, label: date, value: i + 1, count: 1 })),
    10,
    box,
  )

test('점은 실제 날짜 간격에 비례해 놓는다', () => {
  const [a, b, c] = at(['2026-12-01', '2026-12-04', '2026-12-13'])
  assert.equal(a.x, CHART.firstX)
  assert.equal(c.x, CHART.lastX)
  assert.equal(Math.round((c.x - b.x) / (b.x - a.x)), 3)
})

test('날짜가 붙어 있어도 점 사이 간격을 지키고 상자를 벗어나지 않는다', () => {
  const cases = [
    ['2026-11-01', '2026-12-20', '2026-12-21', '2026-12-22'],
    ['2026-11-01', '2026-11-02', '2026-11-03', '2026-12-22'],
    ['2026-12-01', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-31'],
  ]
  for (const box of [CHART, CHART_COMPACT]) {
    for (const dates of cases) {
      const xs = at(dates, box).map((p) => p.x)
      assert.equal(xs[0], box.firstX)
      assert.equal(xs.at(-1), box.lastX)
      for (let i = 1; i < xs.length; i++)
        assert.ok(xs[i] - xs[i - 1] >= box.width * 0.115 - 0.01, `${dates[i]} 간격`)
    }
  }
})

test('누적 선은 기록한 날에만 올라가는 계단이고 오른쪽 끝까지 높이를 유지한다', () => {
  const points = [
    { x: 100, y: 300 },
    { x: 400, y: 200 },
  ]
  assert.equal(stepPath(points, CHART), 'M100 419 H100 V300 H400 V200 H811')
  assert.equal(stepPath([], CHART), '')
})
