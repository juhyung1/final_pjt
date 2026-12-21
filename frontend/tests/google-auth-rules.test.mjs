import assert from 'node:assert/strict'
import test from 'node:test'
import {
  loginNotice,
  reauthNotice,
  withoutGoogleQuery,
} from '../src/features/account/googleAuthRules.ts'

test('loginNotice: 취소·오류 이유별 문구, 모르는 이유는 기본 문구, 쿼리가 없으면 null', () => {
  assert.equal(loginNotice({}), null)
  assert.equal(loginNotice({ oauth: 'denied' }).tone, 'info')
  assert.match(loginNotice({ oauth: 'error', reason: 'NOT_CONFIGURED' }).message, /준비 중/)
  assert.match(loginNotice({ oauth: 'error', reason: 'STATE_MISMATCH' }).message, /다시 시도/)
  assert.match(loginNotice({ oauth: 'error', reason: '<script>' }).message, /문제가 생겼어요/)
})

test('reauthNotice: google 이면 확인됨(탈퇴 버튼을 켠다), 오류면 이유별 문구', () => {
  assert.deepEqual(reauthNotice({}), { notice: null, reauthed: false })
  assert.equal(reauthNotice({ reauth: 'google' }).reauthed, true)
  const mismatch = reauthNotice({ reauth: 'error', reason: 'ACCOUNT_MISMATCH' })
  assert.equal(mismatch.reauthed, false)
  assert.match(mismatch.notice.message, /가입할 때 쓴 구글 계정/)
})

test('withoutGoogleQuery: 결과 쿼리만 지우고 나머지는 둔다', () => {
  assert.deepEqual(withoutGoogleQuery({ oauth: 'error', reason: 'X', redirect: '/a' }), {
    redirect: '/a',
  })
})
