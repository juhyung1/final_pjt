import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  OTHER_GROUP_TITLE,
  activeTabKey,
  groupCompetencies,
} from '../src/utils/competencyGroups.ts'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')

const opt = (id) => ({ id, name: `역량${id}` })
const options = [1, 2, 3, 4, 5, 6].map(opt)
const roles = [
  { id: 10, name: '백엔드', competencyIds: new Set([1, 2, 3]) },
  { id: 20, name: 'QA', competencyIds: new Set([3, 4]) },
  { id: 30, name: '프론트엔드', competencyIds: new Set([5]) },
]
const titles = (groups) => groups.map((g) => g.title)
const ids = (group) => group.items.map((i) => i.id)

test('직무마다 탭 하나이고, 여러 직무의 역량은 그 탭마다 보인다', () => {
  const groups = groupCompetencies(options, roles)
  assert.deepEqual(titles(groups), ['백엔드', 'QA', '프론트엔드', OTHER_GROUP_TITLE])
  assert.deepEqual(groups.map(ids), [[1, 2, 3], [3, 4], [5], [6]])
})

test('어느 직무에도 없는 역량이 없으면 "그 밖" 탭이 없고, 다 고른 직무 탭은 자리를 지킨다', () => {
  const groups = groupCompetencies([opt(4)], roles)
  assert.deepEqual(titles(groups), ['백엔드', 'QA', '프론트엔드'])
  assert.deepEqual(groups.map(ids), [[], [4], []])
})

test('처음 탭은 원하는 직무 순서대로 찾고 없으면 첫 탭이다', () => {
  const groups = groupCompetencies(options, roles)
  assert.equal(activeTabKey(groups, [99, 20, 30]), 'role-20')
  assert.equal(activeTabKey(groups, []), 'role-10')
  assert.equal(activeTabKey([], [20]), '')
})

test('고른 탭을 보이고, "그 밖"의 마지막 역량을 더해 탭이 사라지면 처음 탭으로 돌아간다', () => {
  assert.equal(activeTabKey(groupCompetencies(options, roles), [20], 'other'), 'other')
  const left = groupCompetencies(
    options.filter((o) => o.id !== 6),
    roles,
  )
  assert.equal(activeTabKey(left, [20], 'other'), 'role-20')
})

test('직무 정보가 없으면 탭을 만들지 않는다', () => {
  assert.deepEqual(groupCompetencies(options, []), [])
})

test('고른 역량마다 "도움받아 | 혼자" 버튼을 두고 뜻은 제목 옆에 적는다', () => {
  assert.match(
    read('../src/features/experience/components/CompetencyTagRow.vue'),
    /:options="COMPETENCY_LEVEL_SHORT"/,
  )
  const editor = read('../src/features/experience/components/CompetencyTagEditor.vue')
  assert.match(editor, /도움받아: 설명이나 예시를 보며 · 혼자: 혼자 힘으로 끝까지/)
})
