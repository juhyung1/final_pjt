import assert from 'node:assert/strict'
import test from 'node:test'
import { validateLogin, validateSignup } from '../src/features/account/accountRules.ts'

test('validateLogin: 아이디·비밀번호가 비면 칸별 문구', () => {
  assert.deepEqual(validateLogin({ loginId: ' ', password: '' }), {
    loginId: '아이디를 입력해 주세요.',
    password: '비밀번호를 입력해 주세요.',
  })
  assert.deepEqual(validateLogin({ loginId: 'a', password: 'b' }), {})
})

test('validateSignup: 비밀번호 8자 미만, 이름·닉네임 필수', () => {
  const errors = validateSignup({ loginId: 'minji', password: '1234567', name: '', nickname: ' ' })
  assert.equal(errors.password, '비밀번호는 8자 이상이어야 해요.')
  assert.equal(errors.name, '이름을 입력해 주세요.')
  assert.equal(errors.nickname, '닉네임을 입력해 주세요.')
  assert.equal(errors.loginId, undefined)
})

test('validateSignup: 길이 상한(아이디 50, 비밀번호 72)', () => {
  const errors = validateSignup({
    loginId: 'a'.repeat(51),
    password: 'p'.repeat(73),
    name: 'n',
    nickname: 'n',
  })
  assert.equal(errors.loginId, '아이디는 50자까지 쓸 수 있어요.')
  assert.equal(errors.password, '비밀번호는 72자까지 쓸 수 있어요.')
  assert.deepEqual(
    validateSignup({ loginId: 'a', password: '12345678', name: 'n', nickname: 'n' }),
    {},
  )
})
