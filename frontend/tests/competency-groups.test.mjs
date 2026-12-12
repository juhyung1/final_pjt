import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { OTHER_GROUP_TITLE, groupCompetencies } from '../src/utils/competencyGroups.ts'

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

test('역량을 직무별 머리글로 묶고 어느 직무에도 없는 역량은 마지막에 둔다', () => {
  const groups = groupCompetencies(options, roles)
  assert.deepEqual(titles(groups), ['백엔드', 'QA', '프론트엔드', OTHER_GROUP_TITLE])
  assert.deepEqual(groups.map(ids), [[1, 2, 3], [4], [5], [6]])
})

test('관심 직무 묶음이 맨 앞이고 표시가 붙는다', () => {
  const groups = groupCompetencies(options, roles, '20')
  assert.equal(groups[0].title, 'QA (내 관심 직무)')
  assert.deepEqual(ids(groups[0]), [3, 4])
  // 두 직무에 이어진 역량 3 은 먼저 나온 묶음에만 있다.
  assert.deepEqual(ids(groups[1]), [1, 2])
})

test('같은 역량은 한 번만 보이고, 이미 고른(빠진) 역량은 묶음에서도 빠진다', () => {
  const groups = groupCompetencies(options.filter((o) => o.id !== 2), roles)
  const all = groups.flatMap(ids)
  assert.equal(new Set(all).size, all.length)
  assert.ok(!all.includes(2))
  // 비게 된 묶음은 머리글도 만들지 않는다.
  const only = groupCompetencies([opt(4)], roles)
  assert.deepEqual(titles(only), ['QA'])
})

test('직무 정보가 없거나 고를 역량이 없으면 묶지 않는다', () => {
  assert.deepEqual(groupCompetencies(options, []), [])
  assert.deepEqual(groupCompetencies([], roles), [])
})

test('참여 수준이 필수임을 저장 전에 보여 주고, 묶음 머리글을 그린다', () => {
  assert.match(read('../src/features/experience/components/CompetencyTagRow.vue'), /\(필수\)/)
  const editor = read('../src/features/experience/components/CompetencyTagEditor.vue')
  assert.match(editor, /고른 태그마다 참여 수준은 골라야 해요/)
  assert.match(editor, /v-for="group in groups"/)
})
