import assert from 'node:assert/strict'
import test from 'node:test'
import { sessionUserFrom } from '../src/utils/sessionUser.ts'

// 비회원 GET /auth/me 는 200 + 빈 본문이다. 빈 값은 모두 "로그인 안 함"으로 본다.
test('빈 본문과 null 은 비로그인', () => {
  assert.equal(sessionUserFrom(''), null)
  assert.equal(sessionUserFrom(null), null)
  assert.equal(sessionUserFrom(undefined), null)
})

test('프로필이 있으면 그대로 로그인 사용자', () => {
  const user = { id: 1, loginId: 'a', nickname: '길동', role: 'USER' }
  assert.deepEqual(sessionUserFrom(user), user)
})
