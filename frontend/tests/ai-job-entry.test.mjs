import assert from 'node:assert/strict'
import test from 'node:test'
import {
  aiJobIdParam,
  coverJobKind,
  coverResultQuestion,
  coverTabQuery,
  coverTryOrder,
  isHelperJobOf,
} from '../src/features/posting/aiJobEntry.ts'

test('aiJobId 쿼리는 숫자 문자열만 쓴다', () => {
  assert.equal(aiJobIdParam('31'), '31')
  assert.equal(aiJobIdParam(''), '')
  assert.equal(aiJobIdParam('abc'), '')
  assert.equal(aiJobIdParam('3a'), '')
  assert.equal(aiJobIdParam(undefined), '')
  assert.equal(aiJobIdParam(['31']), '')
})

test('자소서 작업은 feature 로 초안·첨삭을 가른다', () => {
  assert.equal(coverJobKind({ feature: 'COVER_DRAFT', result: { postingId: 9 } }, 9), 'draft')
  assert.equal(coverJobKind({ feature: 'COVER_REVIEW', result: { postingId: 9 } }, 9), 'review')
})

test('자소서 작업이 아닌 feature 는 받지 않는다', () => {
  assert.equal(coverJobKind({ feature: 'POSTING_HELPER', result: { postingId: 9 } }, 9), null)
  assert.equal(coverJobKind({ feature: 'RETRO' }, 9), null)
  assert.equal(coverJobKind({}, 9), null)
})

test('끝난 작업의 공고가 다르면 받지 않고, 결과가 없는 작업(진행 중·실패)은 받는다', () => {
  assert.equal(coverJobKind({ feature: 'COVER_DRAFT', result: { postingId: 8 } }, 9), null)
  assert.equal(coverJobKind({ feature: 'COVER_DRAFT', result: null }, 9), 'draft')
  assert.equal(coverJobKind({ feature: 'COVER_REVIEW', result: {} }, 9), 'review')
})

test('공고 도우미 작업은 feature 와 공고가 맞을 때만 받는다', () => {
  assert.equal(isHelperJobOf({ feature: 'POSTING_HELPER', result: { postingId: 9 } }, 9), true)
  assert.equal(isHelperJobOf({ feature: 'POSTING_HELPER', result: null }, 9), true)
  assert.equal(isHelperJobOf({ feature: 'POSTING_HELPER', result: { postingId: 8 } }, 9), false)
  assert.equal(isHelperJobOf({ feature: 'COVER_DRAFT', result: { postingId: 9 } }, 9), false)
})

test('탭이 review 면 첨삭부터 읽어 보고, 아니면 초안부터 읽어 본다', () => {
  assert.deepEqual(coverTryOrder('review'), ['review', 'draft'])
  assert.deepEqual(coverTryOrder(undefined), ['draft', 'review'])
  assert.deepEqual(coverTryOrder('draft'), ['draft', 'review'])
})

test('작업 종류가 탭을 정한다(초안은 기본 탭이라 쿼리 없음)', () => {
  assert.equal(coverTabQuery('review'), 'review')
  assert.equal(coverTabQuery('draft'), undefined)
})

test('결과의 첫 문항만 입력 칸에 채운다', () => {
  assert.equal(coverResultQuestion({ answers: [{ question: '지원 동기' }] }), '지원 동기')
  assert.equal(coverResultQuestion({ answers: [] }), '')
  assert.equal(coverResultQuestion({ answers: [{ question: null }] }), '')
  assert.equal(coverResultQuestion(null), '')
})
