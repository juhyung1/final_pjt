import assert from 'node:assert/strict'
import test from 'node:test'
import {
  aiJobIdParam,
  coverDraftAction,
  coverJobKind,
  coverResultLimit,
  coverResultQuestion,
  coverTabQuery,
  coverTryOrder,
  isHelperJobOf,
  shouldResetCoverInputs,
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
  assert.equal(coverJobKind({ feature: 'COVER_REWRITE', result: { postingId: 9 } }, 9), 'rewrite')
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

test('탭이 가리키는 종류부터 읽어 보고, 없으면 초안부터 읽어 본다', () => {
  assert.deepEqual(coverTryOrder('review'), ['review', 'draft', 'rewrite'])
  assert.deepEqual(coverTryOrder('rewrite'), ['rewrite', 'draft', 'review'])
  assert.deepEqual(coverTryOrder(undefined), ['draft', 'review', 'rewrite'])
  assert.deepEqual(coverTryOrder('draft'), ['draft', 'review', 'rewrite'])
})

test('작업 종류가 탭을 정한다(초안은 기본 탭이라 쿼리 없음)', () => {
  assert.equal(coverTabQuery('review'), 'review')
  assert.equal(coverTabQuery('rewrite'), 'rewrite')
  assert.equal(coverTabQuery('draft'), undefined)
})

test('결과의 첫 문항만 입력 칸에 채운다', () => {
  assert.equal(coverResultQuestion({ answers: [{ question: '지원 동기' }] }), '지원 동기')
  assert.equal(coverResultQuestion({ answers: [] }), '')
  assert.equal(coverResultQuestion({ answers: [{ question: null }] }), '')
  assert.equal(coverResultQuestion(null), '')
})

test('결과의 첫 문항 글자 수 제한을 숫자로 읽는다(문자열도 받는다)', () => {
  assert.equal(coverResultLimit({ answers: [{ limit: 500 }] }), 500)
  assert.equal(coverResultLimit({ answers: [{ limit: '500' }] }), 500)
  assert.equal(coverResultLimit({ answers: [{ limit: 100 }, { limit: 700 }] }), 100)
  assert.equal(coverResultLimit({ answers: [{ limit: 2000 }] }), 2000)
})

test('결과에 글자 수 제한이 없거나 서버 범위 밖이면 null 이라 기본값을 둔다', () => {
  assert.equal(coverResultLimit({ answers: [{}] }), null)
  assert.equal(coverResultLimit({ answers: [{ limit: null }] }), null)
  assert.equal(coverResultLimit({ answers: [{ limit: '' }] }), null)
  assert.equal(coverResultLimit({ answers: [{ limit: 'abc' }] }), null)
  assert.equal(coverResultLimit({ answers: [{ limit: 50.5 }] }), null)
  assert.equal(coverResultLimit({ answers: [{ limit: 99 }] }), null)
  assert.equal(coverResultLimit({ answers: [{ limit: 2001 }] }), null)
  assert.equal(coverResultLimit({ answers: [] }), null)
  assert.equal(coverResultLimit(null), null)
  assert.equal(coverResultLimit(undefined), null)
})

test('다른 알림 작업을 열면 자소서 입력을 비우고, 쿼리가 사라지거나 그대로면 두며, 처음 진입은 비울 게 없다', () => {
  assert.equal(shouldResetCoverInputs('31', '32'), true) // 알림 → 다른 알림
  assert.equal(shouldResetCoverInputs('', '32'), true) // 일반 진입 → 알림
  assert.equal(shouldResetCoverInputs('32', ''), false) // 알림 → 일반 진입(입력 유지)
  assert.equal(shouldResetCoverInputs('32', '32'), false)
  assert.equal(shouldResetCoverInputs('', ''), false)
})

test('coverDraftAction: 알림으로 들어가면 일반 임시저장을 멈추고, 알림이 사라지면 다시 시작한다', () => {
  assert.equal(coverDraftAction('', '32'), 'stop') // 일반 → 알림
  assert.equal(coverDraftAction('31', '32'), 'stop') // 알림 → 다른 알림
  assert.equal(coverDraftAction('32', ''), 'start') // 알림 → 일반
  assert.equal(coverDraftAction('32', '32'), 'none')
  assert.equal(coverDraftAction('', ''), 'none')
})
