import assert from 'node:assert/strict'
import test from 'node:test'
import { competencyLevels } from '../src/features/analysis/evidenceLevels.ts'

test('핵심 역량마다 근거 경험의 가장 높은 참여 수준을 고르고, 없으면 0', () => {
  const tag = (competencyId, level) => ({ competencyId, name: '', level })
  const rows = competencyLevels(
    [
      { competencyId: 1, name: 'API' },
      { competencyId: 2, name: 'SQL' },
      { competencyId: 3, name: '협업' },
      { competencyId: '이름', name: '번호 없음' },
    ],
    [{ tags: [tag(1, 1), tag(2, null)] }, { tags: [tag(1, 2), tag(undefined, 2)] }],
  )
  assert.deepEqual(
    rows.map((r) => [r.name, r.level]),
    [
      ['API', 2],
      ['SQL', 1],
      ['협업', 0],
    ],
  )
})
