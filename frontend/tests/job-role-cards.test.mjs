import assert from 'node:assert/strict'
import test from 'node:test'
import { hasCareernetContent, jobSourceNote } from '../src/features/posting/jobRoleCards.ts'

test('커리어넷 카드는 직업명이나 설명이 있을 때만 그린다', () => {
  assert.equal(hasCareernetContent(null), false)
  assert.equal(hasCareernetContent(undefined), false)
  assert.equal(hasCareernetContent({ jobName: '', summary: ' ', syncedAt: null }), false)
  assert.equal(hasCareernetContent({ jobName: '', summary: '설명', syncedAt: null }), true)
  assert.equal(hasCareernetContent({ jobName: '직업', summary: '', syncedAt: '2025-09-01' }), true)
})

test('출처 안내는 커리어넷 설명이 보일 때만 커리어넷을 말한다', () => {
  assert.match(jobSourceNote(true), /NCS\)와 커리어넷/)
  assert.doesNotMatch(jobSourceNote(false), /커리어넷/)
  assert.match(jobSourceNote(false), /공공데이터\(NCS\)/)
})
