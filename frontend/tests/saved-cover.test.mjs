import assert from 'node:assert/strict'
import test from 'node:test'
import { createSavedCoverStore } from '../src/api/mock/savedCoverStore.js'
import { withSeoulOffset } from '../src/utils/seoulTime.ts'
import {
  hasCoverContent,
  isCoverComplete,
  savedCoverLook,
  savedCoverProgress,
  savedCoverRoute,
} from '../src/features/posting/savedCover.ts'

const q = (question, text) => ({ question, limit: 500, text })
const item = (rest) => ({
  postingId: 7,
  status: 'WRITING',
  questionCount: 2,
  writtenCount: 1,
  aiJobId: null,
  aiFeature: null,
  ...rest,
})

test('상태 이름: 작성 중·최종본·AI 초안·AI 첨삭·AI 다시 쓰기', () => {
  const label = (rest) => savedCoverLook(item(rest)).label
  assert.equal(label({}), '작성 중')
  assert.equal(label({ status: 'FINISHED' }), '최종본')
  assert.equal(label({ status: 'AI_ONLY', aiFeature: 'COVER_DRAFT' }), 'AI 초안')
  assert.equal(label({ status: 'AI_ONLY', aiFeature: 'COVER_REVIEW' }), 'AI 첨삭')
  assert.equal(label({ status: 'AI_ONLY', aiFeature: 'COVER_REWRITE' }), 'AI 다시 쓰기')
})

test('여는 주소: 저장한 글은 공고로, AI 결과는 작업 번호를 붙인다', () => {
  assert.deepEqual(savedCoverRoute(item({})).query, {})
  assert.deepEqual(
    savedCoverRoute(item({ status: 'AI_ONLY', aiJobId: 3, aiFeature: 'COVER_DRAFT' })).query,
    { aiJobId: '3' },
  )
  assert.deepEqual(
    savedCoverRoute(item({ status: 'AI_ONLY', aiJobId: 3, aiFeature: 'COVER_REVIEW' })).query,
    { aiJobId: '3', tab: 'review' },
  )
  assert.deepEqual(
    savedCoverRoute(item({ status: 'AI_ONLY', aiJobId: 3, aiFeature: 'COVER_REWRITE' })).query,
    { aiJobId: '3', tab: 'rewrite' },
  )
})

test('진행 글과 저장할 수 있는지, 최종본인지', () => {
  assert.equal(savedCoverProgress(item({})), '문항 2개 중 1개 작성')
  const value = (...questions) => ({ questions, excluded: [] })
  assert.equal(hasCoverContent(value(q(' ', ''))), false)
  assert.equal(hasCoverContent(value(q('', '글'))), true)
  assert.equal(isCoverComplete(value(q('문항', '글'), q('문항', ''))), false)
  assert.equal(isCoverComplete(value(q('문항', '글'))), true)
})

test('mock 서버: 버전이 다르면 409, 지우면 AI 초안 줄이 다시 보인다', () => {
  let time = 0
  const store = createSavedCoverStore({
    findPosting: (id) => (id === 7 ? { id, title: '공고', company: '회사' } : null),
    aiJobs: (userId) =>
      userId === 1
        ? [{ id: 3, feature: 'COVER_DRAFT', postingId: 7, finishedAt: '2026-12-23T00:00:00' }]
        : [],
    now: () => `2026-12-23T10:00:0${time++}`,
  })
  const send = (method, url, body = {}, userId = 1) => store.handle({ method, url, body, userId })
  const save = (baseVersion, postingId = 7) =>
    send('put', `/cover-letters/${postingId}`, { questions: [q('문항', '글')], baseVersion })

  assert.equal(send('get', '/cover-letters', {}, null).status, 401)
  assert.equal(send('get', '/cover-letters').data[0].status, 'AI_ONLY')
  assert.equal(send('get', '/cover-letters/7').status, 404)
  assert.equal(save(0, 8).status, 404)
  assert.equal(save(0).data.version, 1)
  assert.equal(save(0).status, 409)
  assert.equal(save(1).data.version, 2)
  assert.deepEqual(
    send('get', '/cover-letters').data.map((i) => i.status),
    ['WRITING'],
  )
  assert.deepEqual(send('get', '/cover-letters', {}, 2).data, [])
  assert.equal(send('delete', '/cover-letters/7').status, 204)
  assert.equal(send('get', '/cover-letters').data[0].status, 'AI_ONLY')
  assert.equal(save(0).status, 200)
  assert.equal(save(2).status, 409) // 지우기 전 버전으로는 다시 만든 글을 덮지 못한다
})

test('서버 시각은 브라우저 시간대와 관계없이 서울 시각으로 읽는다', () => {
  assert.equal(Date.parse(withSeoulOffset('2026-12-23T10:00:00')), Date.UTC(2026, 11, 23, 1))
  assert.equal(withSeoulOffset('2026-12-23T01:00:00Z'), '2026-12-23T01:00:00Z')
})
