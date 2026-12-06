import assert from 'node:assert/strict'
import test from 'node:test'
import { pickSkill, removeSkill, skillChips } from '../src/features/admin/requirementEditSkill.ts'

const java = { id: 7, name: 'Java' }

test('고른 기술이 없으면 칩이 없다', () => {
  assert.deepEqual(skillChips(null), [])
})

test('고른 기술은 id 를 문자열로 바꾼 칩 하나가 된다', () => {
  assert.deepEqual(skillChips(java), [{ id: '7', name: 'Java' }])
})

test('새 기술을 고르면 id·이름만 남기고 이전 기술을 대신한다', () => {
  const picked = pickSkill({ id: 9, name: 'SQL', competencyId: 3, competencyName: '데이터' })
  assert.deepEqual(picked, { id: 9, name: 'SQL' })
})

test('칩을 눌러 지금 기술을 빼면 비워진다', () => {
  assert.equal(removeSkill(java, '7'), null)
})

test('다른 id 이거나 이미 비어 있으면 그대로 둔다', () => {
  assert.equal(removeSkill(java, '8'), java)
  assert.equal(removeSkill(null, '7'), null)
})
