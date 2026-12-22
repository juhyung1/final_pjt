import assert from 'node:assert/strict'
import test from 'node:test'
import { proposalEvidenceSummary } from '../src/utils/proposalEvidence.ts'

const ev = (sourceType) => ({
  key: sourceType + Math.random(),
  sourceType,
  experienceId: null,
  postingId: null,
  title: '',
})

test('종류별 개수를 "기록 2건 · 체크아웃 1건"처럼 묶는다', () => {
  assert.equal(
    proposalEvidenceSummary([ev('EXPERIENCE'), ev('EXPERIENCE'), ev('CHECKIN')]),
    '기록 2건 · 체크아웃 1건',
  )
  assert.equal(
    proposalEvidenceSummary([ev('EXPERIENCE'), ev('EXPERIENCE'), ev('EXPERIENCE')]),
    '기록 3건',
  )
})

test('공고 문장과 모르는 종류도 센다, 비어 있으면 기록 0건', () => {
  assert.equal(proposalEvidenceSummary([ev('POSTING'), ev('X')]), '공고 문장 1건 · 기타 1건')
  assert.equal(proposalEvidenceSummary([]), '기록 0건')
})
