import assert from 'node:assert/strict'
import test from 'node:test'
import { careerShares, competencyFits } from '../src/features/jobDetail/jobFit.ts'

test('핵심 역량마다 그 역량을 붙인 내 경험을 묶고, 번호가 없는 역량은 뺀다', () => {
  const experience = (id, ...ids) => ({ id, competencies: ids.map((c) => ({ competencyId: c })) })
  const fits = competencyFits(
    [
      { competencyId: 1, name: 'API' },
      { competencyId: 2, name: 'SQL' },
      { competencyId: '협업', name: '협업' },
      { competencyId: undefined, name: '이름만' },
    ],
    [experience(10, 1, 3), experience(11, 1)],
  )
  assert.deepEqual(
    fits.map((f) => [f.name, f.experiences.map((e) => e.id)]),
    [
      ['API', [10, 11]],
      ['SQL', []],
    ],
  )
})

test('경력 분포: 서버의 신입·경력 건수에는 무관 공고가 섞여 있어 전체에서 빼서 나눈다', () => {
  // 신입 3 · 경력 5 · 무관 2 → 전체 10, 신입 조건 5건, 경력 조건 7건
  assert.deepEqual(careerShares(10, 5, 7), { newcomer: 3, experienced: 5, any: 2 })
  assert.deepEqual(careerShares(0, 0, 0), { newcomer: 0, experienced: 0, any: 0 })
  // 세는 사이 공고가 바뀌어 숫자가 어긋나도 음수가 되지 않는다
  assert.deepEqual(careerShares(4, 5, 5), { newcomer: 0, experienced: 0, any: 4 })
})
