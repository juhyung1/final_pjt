import assert from 'node:assert/strict'
import test from 'node:test'
import {
  applicationRows,
  applicationTarget,
  postingKey,
  statusCounts,
} from '../src/features/application/applicationBoard.ts'

// 지원 관리(S-34): 지원 상태와 다가오는 일정을 공고마다 한 줄로 합치는 규칙.
const application = (postingId, status, extra = {}) => ({
  postingId,
  livePostingId: null,
  title: `공고 ${postingId}`,
  company: '회사',
  status,
  memo: null,
  appliedAt: null,
  ...extra,
})
const schedule = (id, postingId, date, extra = {}) => ({
  id,
  postingId,
  livePostingId: null,
  postingTitle: postingId ? `공고 ${postingId}` : null,
  company: postingId ? `회사 ${postingId}` : '',
  title: `일정 ${id}`,
  scheduleDate: date,
  scheduleTime: null,
  type: 'DEADLINE',
  ...extra,
})

test('번호가 같은 등록 공고와 실시간 공고는 다른 줄이다', () => {
  assert.notEqual(postingKey({ postingId: 3 }), postingKey({ livePostingId: 3 }))
  assert.equal(postingKey({ postingId: null, livePostingId: null }), '')
  assert.equal(applicationTarget({ postingId: 3 }), 3)
  assert.deepEqual(applicationTarget({ livePostingId: 3 }), { livePostingId: 3 })
  const { rows } = applicationRows(
    [application(3, 'APPLIED'), application(null, 'PLANNED', { livePostingId: 3 })],
    [],
  )
  assert.equal(rows.length, 2)
})

test('같은 공고의 상태와 일정은 한 줄로 합치고, 일정은 가까운 순이다', () => {
  const { rows, others } = applicationRows(
    [application(1, 'INTERVIEW')],
    [schedule(11, 1, '2027-01-09'), schedule(12, 1, '2027-01-02')],
  )
  assert.equal(rows.length, 1)
  assert.equal(rows[0].application.status, 'INTERVIEW')
  assert.deepEqual(
    rows[0].schedules.map((item) => item.id),
    [12, 11],
  )
  assert.deepEqual(others, [])
})

test('다음 일정이 가까운 공고가 먼저, 일정 없는 공고는 받은 순서대로 뒤에 온다', () => {
  const { rows } = applicationRows(
    [application(1, 'APPLIED'), application(2, 'PLANNED'), application(3, 'APPLIED')],
    [schedule(11, 3, '2027-01-02'), schedule(12, 4, '2027-01-01')],
  )
  assert.deepEqual(
    rows.map((row) => row.postingId),
    [4, 3, 1, 2],
  )
  // 지원 상태 없이 일정만 있는 공고도 줄로 나온다
  assert.equal(rows[0].application, null)
  assert.equal(rows[0].title, '공고 4')
  assert.equal(rows[0].company, '회사 4')
})

test('같은 날이면 시간이 이른 일정이 먼저이고, 시간 없는 일정은 그날 맨 앞이다', () => {
  const { rows } = applicationRows(
    [],
    [
      schedule(11, 1, '2027-01-02', { scheduleTime: '14:00' }),
      schedule(12, 1, '2027-01-02', { scheduleTime: '09:00' }),
      schedule(13, 1, '2027-01-02'),
    ],
  )
  assert.deepEqual(
    rows[0].schedules.map((item) => item.id),
    [13, 12, 11],
  )
})

test('공고와 이어지지 않은 일정은 따로 돌려준다', () => {
  const { rows, others } = applicationRows([], [schedule(11, null, '2027-01-02')])
  assert.deepEqual(rows, [])
  assert.deepEqual(
    others.map((item) => item.id),
    [11],
  )
})

test('상태별 건수를 세고 빈 값은 전체다', () => {
  const counts = statusCounts([
    application(1, 'APPLIED'),
    application(2, 'APPLIED'),
    application(3, 'OFFER'),
  ])
  assert.deepEqual(counts, { '': 3, APPLIED: 2, OFFER: 1 })
})
