import assert from 'node:assert/strict'
import test from 'node:test'
import { matchRows } from '../src/features/posting/postingMatch.ts'

const need = (competencyId, name) => ({ competencyId, competencyName: name, name })

test('내 기록 일치: 같은 역량은 한 번만 세고, 있는 역량이 먼저 온다', () => {
  const rows = matchRows([need(1, 'Docker'), need(2, 'SQL'), need(2, 'SQL')], {
    evidenced: [{ competencyId: 2 }],
  })
  assert.deepEqual(
    rows.map((row) => [row.name, row.matched]),
    [
      ['SQL', true],
      ['Docker', false],
    ],
  )
})

test('역량과 이어지지 않은 요구는 셀 수 없어 뺀다', () => {
  assert.deepEqual(matchRows([need(null, '소통')], { evidenced: [] }), [])
})
