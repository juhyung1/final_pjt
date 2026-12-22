import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

// 12/21 QA 11번: 닉네임 중복이 허용됐다. 서버가 409 NICKNAME_DUPLICATE(fieldErrors: nickname)를 주고 화면은 닉네임 칸 아래에 보인다.
// composable 은 http 클라이언트를 끌어와 시험에서 바로 부를 수 없어 글자로 확인한다.
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')

test('가입: 닉네임 중복은 닉네임 칸 아래에만 보이고 폼 아래 문구는 비운다', () => {
  const signup = read('../src/features/account/composables/useSignup.ts')
  assert.match(signup, /fieldErrors\.value = fieldErrorMap\(result\.fieldErrors\)/)
  assert.match(signup, /if \(result\.code === 'NICKNAME_DUPLICATE'\) formError\.value = ''/)
})

test('설정: 닉네임 중복은 개인정보 카드의 닉네임 칸 아래에 보이고, 닉네임을 고치면 지운다', () => {
  const page = read('../src/features/account/composables/useMyPage.ts')
  assert.match(
    page,
    /if \(section === 'account' && err\.code === 'NICKNAME_DUPLICATE'\)\s*nicknameError\.value = err\.message\s*else error\.value = err\.message/,
  )
  assert.match(page, /watch\(\s*\(\) => account\.nickname,\s*\(\) => \{\s*nicknameError\.value = ''/)
  const section = read('../src/features/account/components/AccountSection.vue')
  assert.match(section, /maxlength="50"\s*:error="nicknameError"/)
  assert.match(read('../src/views/auth/SettingsView.vue'), /:nickname-error="page\.nicknameError\.value"/)
})

test('mock 도 운영자 닉네임·탈퇴 표시 이름을 쓰는 닉네임으로 보고 409 를 준다', () => {
  const mock = read('../src/api/mock/adapter.js')
  assert.match(mock, /\['테스트운영자', '탈퇴한 사용자'\]\.includes\(key\)/)
  assert.match(mock, /errorBody\('NICKNAME_DUPLICATE', '이미 사용 중인 닉네임이에요\.'\)/)
  assert.match(mock, /if \(nicknameTaken\(body\.nickname\)\) return nicknameDuplicate\(\)/)
})
