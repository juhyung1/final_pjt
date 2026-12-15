import assert from 'node:assert/strict'
import test from 'node:test'
import { barPercent, buildCompare, deltaText, sweepMode } from '../src/utils/timelineCompare.ts'

const pt = (id, end, experience, preference, line = true) => ({
  analysisId: id,
  status: 'CURRENT',
  createdAt: `${end}T10:00:00`,
  periodStart: '2026-11-01',
  periodEnd: end,
  experience,
  preference,
  holdReason: null,
  line,
  markers: [],
})

test('점이 없으면 empty', () => {
  assert.equal(buildCompare([]).state, 'empty')
  assert.equal(buildCompare([pt(1, '2026-12-01', 50, 50, false)]).state, 'empty')
})

test('하나뿐이면 single: 이전 없음, 변화량 null', () => {
  const c = buildCompare([pt(1, '2026-12-01', 40, 60)])
  assert.equal(c.state, 'single')
  assert.equal(c.previous, null)
  assert.deepEqual(c.axes.map((a) => a.delta), [null, null])
  assert.equal(c.current.experience, 40)
})

test('여럿이면 마지막 둘을 비교하고 선에 안 쓰는 점은 건너뛴다', () => {
  const c = buildCompare([
    pt(1, '2026-12-01', 10, 10),
    pt(2, '2026-12-05', 40, 60),
    pt(3, '2026-12-08', 99, 99, false),
    pt(4, '2026-12-10', 55.5, 50),
  ])
  assert.equal(c.state, 'multi')
  assert.equal(c.previous.experience, 40)
  assert.deepEqual(c.axes.map((a) => a.delta), [15.5, -10])
})

test('한쪽 점수가 근거 부족이면 변화량 null', () => {
  const c = buildCompare([pt(1, '2026-12-01', null, 60), pt(2, '2026-12-05', 50, 70)])
  assert.equal(c.axes[0].delta, null)
  assert.equal(c.axes[1].delta, 10)
})

test('같은 날 두 분석은 라벨이 겹치지 않는다', () => {
  const c = buildCompare([pt(1, '2026-12-05', 10, 10), pt(2, '2026-12-05', 20, 20)])
  assert.equal(c.previous.label, '12/05 분석 1')
  assert.equal(c.current.label, '12/05 분석 2')
})

test('움직임 줄이기면 none, 아니면 sweep', () => {
  assert.equal(sweepMode(true), 'none')
  assert.equal(sweepMode(false), 'sweep')
})

test('막대 길이와 변화 글', () => {
  assert.equal(barPercent(null), 0)
  assert.equal(barPercent(150), 100)
  assert.equal(barPercent(-5), 0)
  assert.equal(deltaText(null), '')
  assert.equal(deltaText(0), '변화 없음')
  assert.equal(deltaText(12), '+12')
  assert.equal(deltaText(-3.5), '-3.5')
})
