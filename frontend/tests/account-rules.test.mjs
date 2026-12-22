import assert from 'node:assert/strict'
import test from 'node:test'
import {
  PASSWORD_SPECIALS,
  emailProblem,
  normalizeEmail,
  passwordChecks,
  validateLogin,
  validatePasswordChange,
  validateResetPassword,
  validateSignup,
} from '../src/features/account/accountRules.ts'

// 비밀번호만 바꿔 보는 가입 입력(확인 칸은 같은 값, 약관은 동의).
const signup = (password) =>
  validateSignup({ ...FILLED, loginId: 'minji@example.com', password, passwordConfirm: password })

// 모든 칸이 올바른 가입 입력. 각 테스트는 여기서 한 칸씩 바꾼다.
const FILLED = {
  loginId: 'a@example.com',
  password: 'Abcdef1!',
  passwordConfirm: 'Abcdef1!',
  name: 'n',
  nickname: 'n',
  agreeTerms: true,
  agreePrivacy: true,
}

test('validateLogin: 아이디·비밀번호가 비면 칸별 문구', () => {
  assert.deepEqual(validateLogin({ loginId: ' ', password: '' }), {
    loginId: '이메일 또는 아이디를 입력해 주세요.',
    password: '비밀번호를 입력해 주세요.',
  })
  assert.deepEqual(validateLogin({ loginId: 'a', password: 'b' }), {})
})

test('validateLogin: 가입 규칙을 걸지 않는다(규칙 전에 가입한 회원도 로그인한다)', () => {
  for (const password of ['password123', 'a'.repeat(30), '짧음', 'abc', 'A'.repeat(72)]) {
    assert.deepEqual(validateLogin({ loginId: 'old', password }), {})
  }
})

test('validateSignup: 이름·닉네임 필수', () => {
  const errors = validateSignup({
    ...FILLED,
    loginId: 'minji@example.com',
    name: '',
    nickname: ' ',
  })
  assert.equal(errors.name, '이름을 입력해 주세요.')
  assert.equal(errors.nickname, '닉네임을 입력해 주세요.')
  assert.equal(errors.loginId, undefined)
  assert.equal(errors.password, undefined)
})

test('validateSignup: 비밀번호 길이는 8~20자', () => {
  assert.equal(signup('Abcde1!').password, '비밀번호는 8자 이상이어야 해요.')
  assert.equal(signup('Abcdefghijklmnopq12!@').password, '비밀번호는 20자까지 쓸 수 있어요.')
  assert.deepEqual(signup('Abcdef1!'), {})
  assert.deepEqual(signup('Abcdefghijklmnop12!@'), {})
  assert.equal(signup('').password, '비밀번호를 입력해 주세요.')
})

test('validateSignup: 대문자·소문자·숫자·특수문자가 하나씩 없으면 항목별 문구', () => {
  assert.equal(signup('12345678!').password, '비밀번호에 영어를 한 글자 이상 넣어 주세요.')
  // 대소문자는 가리지 않는다(12/22)
  for (const ok of ['abcdefg1!', 'ABCDEFG1!', 'a234567!'])
    assert.equal(signup(ok).password, undefined)
  assert.equal(signup('Abcdefgh!').password, '비밀번호에 숫자를 하나 이상 넣어 주세요.')
  assert.equal(
    signup('Abcdefgh1').password,
    '비밀번호에 특수문자를 하나 이상 넣어 주세요. (예: ! @ # $ %)',
  )
  // 옛 규칙으로는 되던 비밀번호
  assert.equal(
    signup('password123').password,
    '비밀번호에 특수문자를 하나 이상 넣어 주세요. (예: ! @ # $ %)',
  )
})

test('validateSignup: 한글·공백·이모지·악센트 문자는 길이와 상관없이 글자 문구', () => {
  const disallowed =
    '비밀번호는 영어, 숫자, 특수문자만 쓸 수 있어요. 한글·공백·이모지는 쓸 수 없어요.'
  for (const password of [
    'Abcdefg1!가',
    'Abcd efg1!',
    ' Abcdefg1!',
    'Abcdefg1!😀',
    'Abcdefg1!é',
    '가나다라마바사아',
    'Abcdefg1!\t',
    'Abcdefg1!\u007f',
    '가', // 짧아도 글자 문구가 먼저
  ]) {
    assert.equal(signup(password).password, disallowed, JSON.stringify(password))
  }
})

test('validateSignup: 특수문자 32개는 모두 쓸 수 있다', () => {
  assert.equal(PASSWORD_SPECIALS.length, 32)
  assert.equal(new Set(PASSWORD_SPECIALS).size, 32)
  for (const c of PASSWORD_SPECIALS) {
    assert.deepEqual(signup(`Abcd123${c}`), {}, c)
  }
  // 서버 PasswordRule 의 ASCII 0x21~0x7E 중 영문·숫자가 아닌 글자와 같은 집합
  const expected = []
  for (let code = 0x21; code <= 0x7e; code++) {
    const c = String.fromCharCode(code)
    if (!/[A-Za-z0-9]/.test(c)) expected.push(c)
  }
  assert.deepEqual([...PASSWORD_SPECIALS].sort(), expected.sort())
})

test('validateSignup: 아이디는 이메일 주소이고 100자까지', () => {
  const at = (loginId) => validateSignup({ ...FILLED, loginId }).loginId
  assert.equal(at(''), '이메일을 입력해 주세요.')
  assert.equal(at('minji'), '이메일 주소 형식으로 입력해 주세요.')
  assert.equal(at(`${'a'.repeat(89)}@example.com`), '이메일은 100자까지 쓸 수 있어요.')
  assert.equal(at(`${'a'.repeat(88)}@example.com`), undefined)
  assert.deepEqual(validateSignup(FILLED), {})
})

test('emailProblem·normalizeEmail: 앞뒤 공백·대소문자를 무시하고 서버 EmailRule 과 같은 모양만 받는다', () => {
  assert.equal(normalizeEmail('  Min.Ji@Example.COM '), 'min.ji@example.com')
  for (const ok of ['a@example.com', ' A+b@sub.example.co.kr ', "o'neil@example.org"]) {
    assert.equal(emailProblem(ok), '', ok)
  }
  for (const bad of [
    'a@b',
    'a b@example.com',
    '@example.com',
    'a@example..com',
    'a@@example.com',
  ]) {
    assert.equal(emailProblem(bad), '이메일 주소 형식으로 입력해 주세요.', bad)
  }
})

test('validateResetPassword·validatePasswordChange: 가입과 같은 새 비밀번호 규칙', () => {
  assert.deepEqual(validateResetPassword({ password: 'Abcdef1!', passwordConfirm: 'Abcdef1!' }), {})
  assert.equal(
    validateResetPassword({ password: 'abc', passwordConfirm: 'abd' }).password,
    '비밀번호는 8자 이상이어야 해요.',
  )
  assert.equal(
    validateResetPassword({ password: 'Abcdef1!', passwordConfirm: 'Abcdef1@' }).passwordConfirm,
    '비밀번호가 서로 달라요.',
  )
  assert.deepEqual(
    validatePasswordChange({ currentPassword: '', newPassword: '', passwordConfirm: '' }),
    {
      newPassword: '비밀번호를 입력해 주세요.',
      passwordConfirm: '비밀번호를 한 번 더 입력해 주세요.',
      currentPassword: '현재 비밀번호를 입력해 주세요.',
    },
  )
  // 현재 비밀번호에는 규칙을 걸지 않는다(규칙 전에 만든 비밀번호)
  assert.deepEqual(
    validatePasswordChange({
      currentPassword: 'password123',
      newPassword: 'Abcdef1!',
      passwordConfirm: 'Abcdef1!',
    }),
    {},
  )
})

test('validateSignup: 비밀번호 확인이 비거나 다르면 확인 칸 오류', () => {
  assert.equal(
    validateSignup({ ...FILLED, passwordConfirm: '' }).passwordConfirm,
    '비밀번호를 한 번 더 입력해 주세요.',
  )
  assert.equal(
    validateSignup({ ...FILLED, passwordConfirm: 'Abcdef1@' }).passwordConfirm,
    '비밀번호가 서로 달라요.',
  )
})

test('validateSignup: 필수 약관 2개에 동의하지 않으면 항목별 오류', () => {
  const errors = validateSignup({ ...FILLED, agreeTerms: false, agreePrivacy: false })
  assert.equal(errors.agreeTerms, '이용약관에 동의해 주세요.')
  assert.equal(errors.agreePrivacy, '개인정보 수집·이용에 동의해 주세요.')
})

test('passwordChecks: 항목은 4개이고 서버 규칙 순서·문구 그대로', () => {
  assert.deepEqual(
    passwordChecks('').map((c) => c.label),
    [
      '8자 이상 20자 이하',
      '영어 1자 이상 (대소문자 상관없음)',
      '숫자 1개 이상',
      '특수문자 1개 이상 (예: ! @ # $ %)',
    ],
  )
  assert.ok(passwordChecks('').every((c) => !c.label.includes('72')))
})

test('passwordChecks: 항목별 충족 여부', () => {
  const okOf = (password) => Object.fromEntries(passwordChecks(password).map((c) => [c.key, c.ok]))
  const none = { length: false, letters: false, digit: false, special: false }
  assert.deepEqual(okOf(''), none)
  assert.deepEqual(okOf('1234567'), { ...none, digit: true })
  assert.deepEqual(okOf('Abcdef1!'), { length: true, letters: true, digit: true, special: true })
  // 대문자만 또는 소문자만이어도 두 번째 항목은 충족(12/22 완화)
  assert.deepEqual(okOf('ABCDEFGH'), { ...none, length: true, letters: true })
  assert.deepEqual(okOf('abcdefgh'), { ...none, length: true, letters: true })
  assert.deepEqual(okOf('Abcdefgh'), { ...none, length: true, letters: true })
  assert.deepEqual(okOf('!!!!!!!!'), { ...none, length: true, special: true })
  // 20자까지 충족, 21자부터 길이 항목 미충족
  assert.equal(okOf('a'.repeat(20)).length, true)
  assert.equal(okOf('a'.repeat(21)).length, false)
  assert.equal(okOf('a'.repeat(7)).length, false)
})
