import assert from 'node:assert/strict'
import test from 'node:test'
import { skillNames } from '../src/features/analysis/roleSkills.ts'

const item = (...tags) => ({
  tags: tags.map(([name, level], index) => ({ competencyId: index, name, level })),
})

test('역량 칩은 참여 수준이 높은 것부터, 같은 이름은 한 번만 나온다', () => {
  const items = [item(['SQL 작성', 1], ['API 설계', 1]), item(['API 설계', 2])]
  assert.deepEqual(skillNames(items), ['API 설계', 'SQL 작성'])
})

test('"없음"으로 표시한 역량과 이름 없는 태그는 빼고, 최대 4개다', () => {
  assert.deepEqual(skillNames([item(['없음', 0], ['', 2])]), [])
  assert.deepEqual(skillNames([]), [])
  const many = item(['가', 1], ['나', 1], ['다', 1], ['라', 1], ['마', 2])
  assert.deepEqual(skillNames([many]), ['마', '가', '나', '다'])
})
