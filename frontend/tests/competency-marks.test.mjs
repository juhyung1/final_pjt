import assert from 'node:assert/strict'
import test from 'node:test'
import { competencyLegend, competencyMarks } from '../src/features/experience/competencyMarks.ts'

const role = (id, name, ids) => ({ id, name, competencyIds: new Set(ids) })
const roles = [
  role(1, '백엔드', [1, 4]),
  role(2, '프론트엔드', [8]),
  role(3, '데이터', [4, 13]),
  role(4, 'QA', [19]),
]

test('한 직무의 역량은 직무 순서대로 다른 색이고 이름은 직무 이름이다', () => {
  const marks = competencyMarks(roles)
  assert.deepEqual(marks.get(1), { tone: 'primary', label: '백엔드' })
  assert.deepEqual(marks.get(8), { tone: 'mint', label: '프론트엔드' })
  assert.deepEqual(marks.get(13), { tone: 'notice', label: '데이터' })
  assert.deepEqual(marks.get(19), { tone: 'purple', label: 'QA' })
})

test('여러 직무에 속한 역량은 회색 공통이고, 어느 직무에도 없으면 표시가 없다', () => {
  const marks = competencyMarks(roles)
  assert.deepEqual(marks.get(4), { tone: 'neutral', label: '공통: 백엔드·데이터' })
  assert.equal(marks.get(99), undefined)
})

test('범례는 직무 순서대로이고 겹치는 역량이 있을 때만 공통을 붙인다', () => {
  assert.deepEqual(
    competencyLegend(roles).map((i) => i.label),
    ['백엔드', '프론트엔드', '데이터', 'QA', '공통'],
  )
  assert.deepEqual(
    competencyLegend(roles.slice(0, 2)).map((i) => i.label),
    ['백엔드', '프론트엔드'],
  )
  assert.deepEqual(competencyLegend([]), [])
})

test('색보다 직무가 많으면 남은 직무는 칠하지 않는다', () => {
  const many = [...roles, role(5, '보안', [30])]
  assert.equal(competencyMarks(many).get(30), undefined)
  assert.equal(competencyLegend(many).length, 5)
})
