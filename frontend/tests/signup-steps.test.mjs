import assert from 'node:assert/strict'
import test from 'node:test'
import { SIGNUP_STEPS, accountErrors, stepOfErrors } from '../src/features/account/signupSteps.ts'
import { isMemberPath } from '../src/utils/lockedPage.ts'

test('가입 단계는 이메일·계정·약관·내 상황 네 개다', () => {
  assert.deepEqual(
    SIGNUP_STEPS.map((s) => s.label),
    ['이메일', '계정', '약관', '내 상황(선택)'],
  )
})

test('계정 단계의 "다음"은 아직 안 본 약관 오류로 막히지 않는다', () => {
  assert.deepEqual(accountErrors({ agreeTerms: 'x', agreePrivacy: 'x' }), {})
  assert.deepEqual(accountErrors({ nickname: 'n', agreeTerms: 'x' }), { nickname: 'n' })
})

test('오류는 가장 앞 단계에서 보인다', () => {
  assert.equal(stepOfErrors({ loginId: 'x', nickname: 'x' }, 3), 1)
  assert.equal(stepOfErrors({ nickname: 'x', agreeTerms: 'x' }, 3), 2)
  assert.equal(stepOfErrors({ agreeTerms: 'x' }, 3), 3)
  assert.equal(stepOfErrors({}, 3), 3)
})

test('로그인 안내는 돌아갈 곳이 회원 전용 화면일 때만 보인다', () => {
  const metaOf = (path) =>
    path.startsWith('/me') ? { auth: true } : path.startsWith('/admin') ? { admin: true } : {}
  assert.equal(isMemberPath('/me?tab=profile', metaOf), true)
  assert.equal(isMemberPath('/admin/users', metaOf), true)
  assert.equal(isMemberPath('/terms', metaOf), false)
  assert.equal(isMemberPath(undefined, metaOf), false)
  assert.equal(
    isMemberPath('//evil.com', () => ({ auth: true })),
    false,
  )
})
