import assert from 'node:assert/strict'
import test from 'node:test'
import {
  barHitArea,
  barPath,
  buildActivityPoints,
  buildPreferencePoints,
  CHART,
  CHART_COMPACT,
  dateLabel,
  plotPoints,
  yMaxOf,
} from '../src/features/progress/points.ts'

test('날짜 라벨은 월·일을 숫자로 읽기 좋게 바꾼다', () => {
  assert.equal(dateLabel('2026-12-04'), '12월 4일')
  assert.equal(dateLabel('2026-01-11'), '1월 11일')
  assert.equal(dateLabel('오늘'), '오늘')
})

test('활동 기록의 막대 값은 그날 남긴 건수이고 앞 날짜를 더하지 않는다', () => {
  const points = buildActivityPoints(['2026-12-11', '2026-12-04', '2026-12-11', '2026-12-17'])
  assert.deepEqual(
    points.map((p) => [p.date, p.value, p.count]),
    [
      ['2026-12-04', 1, 1],
      ['2026-12-11', 2, 2],
      ['2026-12-17', 1, 1],
    ],
  )
})

test('날짜가 많으면 최근 limit 개만 남기고 각 날짜의 건수만 남는다', () => {
  const dates = Array.from({ length: 8 }, (_, i) => `2026-12-0${i + 1}`)
  const points = buildActivityPoints([...dates, '2026-12-07'], 3)
  assert.deepEqual(
    points.map((p) => [p.date, p.value]),
    [
      ['2026-12-06', 1],
      ['2026-12-07', 2],
      ['2026-12-08', 1],
    ],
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

test('막대 좌표는 Figma 그래프 안에 놓인다', () => {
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

test('막대는 실제 날짜 간격에 비례해 놓는다', () => {
  const [a, b, c] = at(['2026-12-01', '2026-12-04', '2026-12-13'])
  assert.equal(a.x, CHART.firstX)
  assert.equal(c.x, CHART.lastX)
  assert.equal(Math.round((c.x - b.x) / (b.x - a.x)), 3)
})

test('날짜가 붙어 있어도 막대 사이 간격을 지키고 상자를 벗어나지 않는다', () => {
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

test('막대는 바닥에서 값 높이까지 따로 서고 위쪽 모서리만 둥글다', () => {
  assert.equal(
    barPath({ x: 100, y: 300 }, CHART),
    'M78 419 V305 Q78 300 83 300 H117 Q122 300 122 305 V419 Z',
  )
  assert.equal(
    barPath({ x: 100, y: 200 }, CHART_COMPACT),
    'M89 285 V205 Q89 200 94 200 H106 Q111 200 111 205 V285 Z',
  )
})

test('막대와 누르는 영역은 옆과 겹치지 않고 상자 안이며, 값이 작아도 넉넉하다', () => {
  // 가장 촘촘한 경우: 6개 날짜가 모두 붙어 있다.
  const dates = ['2026-11-01', '2026-12-18', '2026-12-19', '2026-12-20', '2026-12-21', '2026-12-22']
  for (const box of [CHART, CHART_COMPACT]) {
    const plotted = at(dates, box)
    const areas = plotted.map((p) => barHitArea(p, box))
    assert.ok(plotted[0].x - box.barWidth / 2 > box.left)
    assert.ok(plotted.at(-1).x + box.barWidth / 2 < box.right)
    areas.forEach((area, i) => {
      assert.ok(area.width >= box.barWidth, '막대 폭을 다 덮는다')
      assert.ok(area.y < plotted[i].y && area.y + area.height > box.zeroY, '막대를 다 덮는다')
      assert.ok(box.zeroY - area.y >= 56, '작은 막대도 높이를 확보한다')
      assert.ok(area.x >= 0 && area.x + area.width <= box.width)
      if (i > 0) assert.ok(areas[i - 1].x + areas[i - 1].width <= area.x, `${dates[i]} 겹침`)
    })
  }
})
