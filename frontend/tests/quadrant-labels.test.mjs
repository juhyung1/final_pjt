import assert from 'node:assert/strict'
import test from 'node:test'
import { labelWidth, placeLabels } from '../src/api/quadrantLabels.ts'

// 390 폭에서 점을 놓는 자리와 비슷한 크기
const W = 260
const H = 176
const NAMES = ['백엔드', '프론트엔드', '데이터 엔지니어링', 'QA']
const points = (scores) => scores.map(([x, y], i) => ({ name: NAMES[i], x, y }))

const center = (p) => ({ cx: (p.x / 100) * W, cy: (1 - p.y / 100) * H })
const labelBox = (p, place) => {
  const { cx, cy } = center(p)
  const width = labelWidth(p.name)
  const left = place.side === 'right' ? cx + 12 : cx - 12 - width
  const middle = cy + place.dy
  return { left, right: left + width, top: middle - 8, bottom: middle + 8 }
}
const dotBox = (p) => {
  const { cx, cy } = center(p)
  return { left: cx - 7, right: cx + 7, top: cy - 7, bottom: cy + 7 }
}
const hits = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top

function problems(list, places) {
  const labels = list.map((p, i) => labelBox(p, places[i]))
  const found = []
  labels.forEach((a, i) => {
    labels.forEach((b, j) => {
      if (j > i && hits(a, b)) found.push(`이름 ${i}-${j}`)
    })
    list.forEach((p, j) => {
      if (j !== i && hits(a, dotBox(p))) found.push(`이름 ${i}-점 ${j}`)
    })
    if (a.left < -20 || a.right > W + 20) found.push(`밖 ${i}`)
  })
  return found
}

test('점수가 비슷한 직무 이름끼리, 이름과 다른 점이 겹치지 않는다', () => {
  const sets = [
    [
      [72.5, 80],
      [65, 75],
      [55, 78],
      [71.4, 82],
    ],
    [
      [50, 50],
      [50, 50],
      [50, 50],
      [50, 50],
    ],
    [
      [100, 100],
      [98, 98],
      [96, 100],
      [100, 96],
    ],
    [
      [0, 0],
      [2, 2],
      [4, 0],
      [0, 4],
    ],
    [
      [34.8, 19.2],
      [21.9, 8.9],
      [5.7, 3.4],
      [21.1, 32],
    ],
  ]
  for (const scores of sets) {
    const list = points(scores)
    assert.deepEqual(problems(list, placeLabels(list, W, H)), [], JSON.stringify(scores))
  }
})

test('이름이 그림 밖으로 나가면 반대쪽에 놓는다', () => {
  const list = [{ name: '데이터 엔지니어링', x: 80, y: 50 }]
  assert.deepEqual(placeLabels(list, W, H), [{ side: 'left', dy: 0 }])
})

test('서로 멀면 이름을 옮기지 않고, 크기를 모르면 기본 자리를 준다', () => {
  const list = points([
    [10, 10],
    [30, 90],
    [20, 50],
    [90, 30],
  ])
  const usual = ['right', 'right', 'right', 'left'].map((side) => ({ side, dy: 0 }))
  assert.deepEqual(placeLabels(list, W, H), usual)
  assert.deepEqual(placeLabels(list, 0, 0), usual)
})
