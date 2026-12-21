import assert from 'node:assert/strict'
import test from 'node:test'
import { validateLogin, validateSignup } from '../src/features/account/accountRules.ts'

// 모든 칸이 올바른 가입 입력. 각 테스트는 여기서 한 칸씩 바꾼다.
const FILLED = {
  loginId: 'a',
  password: '12345678',
  passwordConfirm: '12345678',
  name: 'n',
  nickname: 'n',
  agreeTerms: true,
  agreePrivacy: true,
}

test('validateLogin: 아이디·비밀번호가 비면 칸별 문구', () => {
  assert.deepEqual(validateLogin({ loginId: ' ', password: '' }), {
    loginId: '아이디를 입력해 주세요.',
    password: '비밀번호를 입력해 주세요.',
  })
  assert.deepEqual(validateLogin({ loginId: 'a', password: 'b' }), {})
})

test('validateSignup: 비밀번호 8자 미만, 이름·닉네임 필수', () => {
  const errors = validateSignup({ ...FILLED, loginId: 'minji', password: '1234567', passwordConfirm: '1234567', name: '', nickname: ' ' })
  assert.equal(errors.password, '비밀번호는 8자 이상이어야 해요.')
  assert.equal(errors.name, '이름을 입력해 주세요.')
  assert.equal(errors.nickname, '닉네임을 입력해 주세요.')
  assert.equal(errors.loginId, undefined)
})

test('validateSignup: 길이 상한(아이디 50, 비밀번호 72)', () => {
  const errors = validateSignup({
    ...FILLED,
    loginId: 'a'.repeat(51),
    password: 'p'.repeat(73),
    passwordConfirm: 'p'.repeat(73),
  })
  assert.equal(errors.loginId, '아이디는 50자까지 쓸 수 있어요.')
  assert.equal(errors.password, '비밀번호는 72자까지 쓸 수 있어요.')
  assert.deepEqual(
    validateSignup(FILLED),
    {},
  )
})

test('validateSignup: 비밀번호 확인이 비거나 다르면 확인 칸 오류', () => {
  assert.equal(
    validateSignup({ ...FILLED, passwordConfirm: '' }).passwordConfirm,
    '비밀번호를 한 번 더 입력해 주세요.',
  )
  assert.equal(
    validateSignup({ ...FILLED, passwordConfirm: '12345679' }).passwordConfirm,
    '비밀번호가 서로 달라요.',
  )
})

test('validateSignup: 필수 약관 2개에 동의하지 않으면 항목별 오류', () => {
  const errors = validateSignup({ ...FILLED, agreeTerms: false, agreePrivacy: false })
  assert.equal(errors.agreeTerms, '이용약관에 동의해 주세요.')
  assert.equal(errors.agreePrivacy, '개인정보 수집·이용에 동의해 주세요.')
})

test('passwordChecks: 8자 이상, 72자·72바이트 이하를 항목별로 확인', async () => {
  const { passwordChecks } = await import('../src/features/account/accountRules.ts')
  const okOf = (password) => Object.fromEntries(passwordChecks(password).map((c) => [c.key, c.ok]))
  assert.deepEqual(okOf(''), { min: false, max: true })
  assert.deepEqual(okOf('1234567'), { min: false, max: true })
  assert.deepEqual(okOf('12345678'), { min: true, max: true })
  assert.deepEqual(okOf('a'.repeat(72)), { min: true, max: true })
  assert.deepEqual(okOf('a'.repeat(73)), { min: true, max: false })
  // 한글은 글자당 3바이트라 24자(72바이트)까지, 25자는 바이트 초과
  assert.deepEqual(okOf('가'.repeat(24)), { min: true, max: true })
  assert.deepEqual(okOf('가'.repeat(25)), { min: true, max: false })
})
