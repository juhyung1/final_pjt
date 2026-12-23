import assert from 'node:assert/strict'
import test from 'node:test'
import { firstExperienceId, groupProposalEvidence } from '../src/utils/proposalEvidence.ts'

const ev = (key, sourceType, ids = {}, title = '') => ({
  key,
  sourceType,
  experienceId: null,
  postingId: null,
  title,
  ...ids,
})

test('같은 경험의 경험·체크아웃 근거는 한 줄로 합치고 종류는 한 번씩만 적는다', () => {
  const rows = groupProposalEvidence([
    ev('EXP-5', 'EXPERIENCE', { experienceId: 5 }, 'API 설계'),
    ev('EXP-4', 'EXPERIENCE', { experienceId: 4 }, '주문 테이블 설계'),
    ev('CHK-2', 'CHECKIN', { experienceId: 4 }, '주문 테이블 설계'),
    ev('CHK-3', 'CHECKIN', { experienceId: 4 }, '주문 테이블 설계'),
  ])
  assert.deepEqual(
    rows.map((r) => [r.title, r.labels]),
    [
      ['API 설계', ['경험']],
      ['주문 테이블 설계', ['경험', '체크아웃']],
    ],
  )
})

test('같은 공고의 문장 여러 개도 한 줄이고, 번호가 같아도 경험과 섞이지 않는다', () => {
  const rows = groupProposalEvidence([
    ev('REQ-11', 'POSTING', { postingId: 1 }, '문장 1'),
    ev('REQ-12', 'POSTING', { postingId: 1 }, '문장 2'),
    ev('EXP-1', 'EXPERIENCE', { experienceId: 1 }, '경험 1'),
  ])
  assert.deepEqual(
    rows.map((r) => [r.postingId, r.experienceId, r.labels]),
    [
      [1, null, ['공고']],
      [null, 1, ['경험']],
    ],
  )
})

test('id 가 없거나 모르는 종류인 근거는 합치지 않고 제목만 남긴다', () => {
  const rows = groupProposalEvidence([ev('X-1', 'X', {}, '가'), ev('X-2', 'X', {}, '나')])
  assert.deepEqual(
    rows.map((r) => [r.title, r.labels]),
    [
      ['가', []],
      ['나', []],
    ],
  )
  assert.deepEqual(groupProposalEvidence([]), [])
})

test('첫 근거 경험: 공고가 앞에 있어도 처음 나온 경험을 고르고, 없으면 null', () => {
  const posting = ev('REQ-1', 'POSTING', { postingId: 9 })
  const checkin = ev('CHK-2', 'CHECKIN', { experienceId: 4 })
  assert.equal(firstExperienceId([posting, checkin]), 4)
  assert.equal(firstExperienceId([posting]), null)
})
