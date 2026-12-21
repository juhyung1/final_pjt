import assert from 'node:assert/strict'
import test from 'node:test'
import {
  MAX_RECENT_COVER_POSTINGS,
  addCoverPosting,
  coverPostingOptions,
  parseCoverPostings,
  rememberableCoverPosting,
} from '../src/utils/coverPostings.ts'

test('parseCoverPostings: 깨진 값과 모양이 다른 항목은 건너뛴다', () => {
  assert.deepEqual(parseCoverPostings(null), [])
  assert.deepEqual(parseCoverPostings('not json'), [])
  assert.deepEqual(parseCoverPostings('{"a":1}'), [])
  assert.deepEqual(
    parseCoverPostings(JSON.stringify([{ id: 1, label: 'A' }, { id: 'x', label: 'B' }, { id: 2, label: ' ' }])),
    [{ id: 1, label: 'A' }],
  )
})

test('addCoverPosting: 맨 앞에 두고 같은 공고는 합치며 개수를 넘으면 오래된 것을 뺀다', () => {
  const list = [
    { id: 1, label: 'A' },
    { id: 2, label: 'B' },
  ]
  assert.deepEqual(addCoverPosting(list, { id: 2, label: 'B2' }), [
    { id: 2, label: 'B2' },
    { id: 1, label: 'A' },
  ])
  assert.equal(addCoverPosting(list, { id: 3, label: '  ' }), list)
  let many = []
  for (let i = 0; i < MAX_RECENT_COVER_POSTINGS + 3; i++) many = addCoverPosting(many, { id: i, label: `P${i}` })
  assert.equal(many.length, MAX_RECENT_COVER_POSTINGS)
  assert.equal(many[0].id, MAX_RECENT_COVER_POSTINGS + 2)
})

test('coverPostingOptions: 지금 공고가 맨 앞이고 다른 곳에서 온 같은 공고는 한 번만', () => {
  const current = { id: 5, label: '지금' }
  const choices = [{ id: 5, label: '지금(서버)' }, { id: 6, label: 'C' }]
  const recent = [{ id: 6, label: 'C(기억)' }, { id: 7, label: 'D' }]
  assert.deepEqual(coverPostingOptions(current, choices, recent), [
    { id: 5, label: '지금' },
    { id: 6, label: 'C' },
    { id: 7, label: 'D' },
  ])
})

test('rememberableCoverPosting: 주소의 공고와 불러온 공고가 같을 때만 기억한다', () => {
  assert.deepEqual(rememberableCoverPosting(2, 2, 'B'), { id: 2, label: 'B' })
  // 공고 A 에서 B 로 옮기는 중: 주소는 B, 불러온 건 아직 A
  assert.equal(rememberableCoverPosting(2, 1, 'A 이름'), null)
  assert.equal(rememberableCoverPosting(2, null, 'A 이름'), null)
  assert.equal(rememberableCoverPosting(2, undefined, 'x'), null)
  assert.equal(rememberableCoverPosting(2, 2, '  '), null)
  assert.equal(rememberableCoverPosting(Number.NaN, Number.NaN, 'x'), null)
})
