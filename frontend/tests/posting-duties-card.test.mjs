import assert from 'node:assert/strict'
import { test } from 'node:test'
import { dutyChips, MAX_DUTY_CHIPS } from '../src/features/posting/dutiesCard.ts'
import { summaryResultText } from '../src/features/admin/adminSummaryText.ts'

const req = (name, requirementType) => ({ id: 1, name, competencyName: name, requirementType })

test('요구 역량 칩은 같은 이름을 합치고 필수를 먼저 둔다', () => {
  const chips = dutyChips([req('SQL', 'PREFERRED'), req('협업', 'REQUIRED'), req('SQL', 'REQUIRED'), req(' ', 'REQUIRED')])
  assert.deepEqual(chips, [
    { name: 'SQL', required: true },
    { name: '협업', required: true },
  ])
})

test('요구 역량 칩은 최대 개수를 넘기지 않는다', () => {
  const many = Array.from({ length: 20 }, (_, i) => req(`역량${i}`, 'PREFERRED'))
  assert.equal(dutyChips(many).length, MAX_DUTY_CHIPS)
  assert.deepEqual(dutyChips([]), [])
})

test('요약 생성 결과 문구', () => {
  assert.equal(summaryResultText({ requested: 0, generated: 0, failed: 0 }), '요약이 필요한 공고가 없어요.')
  assert.equal(summaryResultText({ requested: 5, generated: 5, failed: 0 }), '5건 중 5건을 만들었어요.')
  assert.match(summaryResultText({ requested: 5, generated: 3, failed: 2 }), /2건은 실패/)
})
