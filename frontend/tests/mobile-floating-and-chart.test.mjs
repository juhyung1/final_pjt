import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  CHART,
  CHART_COMPACT,
  plotPoints,
  shortDateLabel,
} from '../src/features/progress/points.ts'
import { nextScrollAnchor, nextScrollHidden } from '../src/utils/scrollHide.ts'

const src = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')

test('떠 있는 버튼은 내리면 숨고, 올리거나 맨 위에 오면 보인다', () => {
  assert.equal(nextScrollHidden(false, 200, 300), true)
  assert.equal(nextScrollHidden(true, 300, 200), false)
  assert.equal(nextScrollHidden(true, 300, 40), false)
  // 8px 미만으로 흔들리면 그대로 둔다
  assert.equal(nextScrollHidden(true, 300, 296), true)
  assert.equal(nextScrollHidden(false, 300, 304), false)
})

test('천천히 내려도 움직인 거리가 쌓여 숨는다', () => {
  let anchor = 200
  let hidden = false
  for (let y = 203; y <= 212; y += 3) {
    hidden = nextScrollHidden(hidden, anchor, y)
    anchor = nextScrollAnchor(anchor, y)
  }
  assert.equal(hidden, true)
})

test('도움말과 AI 도우미 버튼은 모바일에서만 스크롤에 따라 숨는다', () => {
  for (const path of [
    '../src/features/tour/components/CoachTour.vue',
    '../src/features/assistant/components/AssistantWidget.vue',
  ]) {
    assert.match(src(path), /isScrollHidden && 'max-md:invisible max-md:opacity-0'/)
  }
})

test('도움말을 끝내거나 AI 도우미를 닫으면 숨은 버튼을 다시 보인 뒤 포커스를 돌려준다', () => {
  assert.match(
    src('../src/features/tour/components/CoachTour.vue'),
    /isScrollHidden\.value = false\s+await nextTick\(\)\s+if \(back[^\n]*back\.focus/,
  )
  assert.match(
    src('../src/features/assistant/components/AssistantWidget.vue'),
    /isScrollHidden\.value = false\s+await nextTick\(\)\s+launcher\.value\?\.focus/,
  )
})

test('좁은 그래프의 막대는 상자 안에 있고, 기본 좌표는 그대로다', () => {
  const points = [1, 2, 3, 4, 5, 5].map((value, i) => ({
    date: `2026-12-0${i + 1}`,
    label: '',
    value,
    count: 1,
  }))
  const compact = plotPoints(points, 5, CHART_COMPACT)
  assert.equal(compact[0].x, CHART_COMPACT.firstX)
  assert.equal(compact.at(-1).x, CHART_COMPACT.lastX)
  assert.equal(compact.at(-1).y, CHART_COMPACT.topY)
  assert.equal(plotPoints(points, 5)[0].x, CHART.firstX)
  assert.equal(CHART.barWidth, 44)
  assert.equal(CHART_COMPACT.barWidth, 22)
})

test('좁은 그래프 날짜는 월/일로 짧게 쓴다', () => {
  assert.equal(shortDateLabel('2026-12-04'), '12/4')
  assert.equal(shortDateLabel('없음'), '없음')
})
