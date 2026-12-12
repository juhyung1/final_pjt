import assert from 'node:assert/strict'
import test from 'node:test'
import { buildPointLabels, dropOverlappingTicks } from '../src/utils/pointLabels.ts'

// 오래된 순으로 정렬된 점. periodEnd 만 라벨에 쓰인다.
const p = (analysisId, periodEnd) => ({ analysisId, periodEnd })
const labelsOf = (points) => points.map((x) => buildPointLabels(points).get(x.analysisId))

test('분석이 하나면 날짜만 쓰고 그 분석이 최신이다', () => {
  const [a] = labelsOf([p(1, '2026-12-12')])
  assert.deepEqual(a, { order: 0, tick: '12/12', text: '12/12', latest: true })
})

test('같은 날 두 건은 순서 번호를 붙이고 마지막 하나만 최신이다', () => {
  const [a, b] = labelsOf([p(1, '2026-12-12'), p(2, '2026-12-12')])
  assert.equal(a.text, '12/12 분석 1')
  assert.equal(b.text, '12/12 분석 2')
  assert.equal(b.tick, '12/12 (2)')
  assert.deepEqual([a.latest, b.latest], [false, true])
})

test('세 건이 섞인 날이면 같은 날만 번호를 붙인다', () => {
  const [a, b, c] = labelsOf([p(1, '2026-12-10'), p(2, '2026-12-12'), p(3, '2026-12-12')])
  assert.equal(a.text, '12/10')
  assert.equal(a.order, 0)
  assert.equal(b.text, '12/12 분석 1')
  assert.equal(c.text, '12/12 분석 2')
  assert.deepEqual([a.latest, b.latest, c.latest], [false, false, true])
})

test('최신 표시는 같은 날 첫 건에는 붙지 않는다', () => {
  const labels = labelsOf([p(5, '2026-12-12'), p(6, '2026-12-12'), p(7, '2026-12-12')])
  assert.deepEqual(
    labels.map((l) => l.latest),
    [false, false, true],
  )
  assert.deepEqual(
    labels.map((l) => l.order),
    [1, 2, 3],
  )
})

test('순서는 들어온 순서(만든 시각, id 로 정렬된 순서)를 그대로 따른다', () => {
  const labels = buildPointLabels([p(9, '2026-12-12'), p(3, '2026-12-12')])
  assert.equal(labels.get(9).order, 1)
  assert.equal(labels.get(3).order, 2)
})

test('점이 없으면 빈 맵', () => {
  assert.equal(buildPointLabels([]).size, 0)
})

test('연도가 다르면 같은 날로 묶지 않고, 날짜 없는 점은 번호를 붙이지 않는다', () => {
  const labels = buildPointLabels([
    p(1, '2025-12-12'),
    p(2, '2026-12-12'),
    { analysisId: 3, periodEnd: null, createdAt: null },
    { analysisId: 4, periodEnd: null, createdAt: null },
  ])
  assert.equal(labels.get(1).order, 0)
  assert.equal(labels.get(2).order, 0)
  assert.equal(labels.get(3).order, 0)
  assert.equal(labels.get(4).text, '')
})

test('눈금이 겹치면 앞 눈금을 빼고 마지막(end 정렬)은 남긴다', () => {
  // 12점, 인덱스 9·11 두 눈금이 x 50 차이인데 둘 다 "12/12 (n)" 글
  const ticks = [
    { x: 100, anchor: 'middle', text: '12/05' },
    { x: 250, anchor: 'middle', text: '12/12 (3)' },
    { x: 300, anchor: 'end', text: '12/12 (4)' },
  ]
  const kept = dropOverlappingTicks(ticks)
  assert.deepEqual(kept.map((t) => t.x), [100, 300])
})

test('겹치지 않으면 눈금을 그대로 둔다', () => {
  const ticks = [
    { x: 50, anchor: 'middle', text: '12/01' },
    { x: 200, anchor: 'middle', text: '12/05' },
    { x: 350, anchor: 'end', text: '12/12 (2)' },
  ]
  assert.equal(dropOverlappingTicks(ticks).length, 3)
})
