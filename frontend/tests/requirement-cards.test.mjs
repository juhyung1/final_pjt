import assert from 'node:assert/strict'
import test from 'node:test'
import { groupRequirementCards } from '../src/utils/requirementCards.ts'

const req = (id, o = {}) => ({
  id, name: 'n', skillId: id, competencyId: 1, skillName: `S${id}`,
  competencyName: '백엔드', requirementType: 'REQUIRED', quote: 'Spring 경험', ...o,
})

test('같은 인용·역량은 한 카드에 기술 칩이 모인다', () => {
  const g = groupRequirementCards([req(1), req(2, { quote: ' Spring  경험 ' })])
  assert.equal(g.length, 1)
  assert.deepEqual(g[0].skills, ['S1', 'S2'])
})
test('다른 인용은 분리한다', () => {
  assert.equal(groupRequirementCards([req(1), req(2, { quote: '다른 문장' })]).length, 2)
})
test('다른 역량은 분리한다', () => {
  assert.equal(groupRequirementCards([req(1), req(2, { competencyId: 2 })]).length, 2)
})
test('필수와 우대는 섞지 않는다', () => {
  assert.equal(groupRequirementCards([req(1), req(2, { requirementType: 'PREFERRED' })]).length, 2)
})
test('빈 skills 와 한 항목뿐인 경우', () => {
  const g = groupRequirementCards([req(1, { skillName: '' })])
  assert.equal(g.length, 1)
  assert.deepEqual(g[0].skills, [])
  assert.deepEqual(groupRequirementCards([]), [])
})
test('인용이 비면 합치지 않는다', () => {
  assert.equal(groupRequirementCards([req(1, { quote: '' }), req(2, { quote: '' })]).length, 2)
})
