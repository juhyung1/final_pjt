import assert from 'node:assert/strict'
import test from 'node:test'
import { authLocation, isLockedRoute, lockedPageInfo } from '../src/utils/lockedPage.ts'

test('isLockedRoute: 비로그인 + meta.auth 만 잠근다', () => {
  assert.equal(isLockedRoute({ auth: true }, false), true)
  assert.equal(isLockedRoute({ auth: true }, true), false)
  assert.equal(isLockedRoute({}, false), false)
  assert.equal(isLockedRoute({ guestOnly: true }, false), false)
})

test('isLockedRoute: 운영자 화면은 잠금 대신 기존 리다이렉트를 쓴다', () => {
  assert.equal(isLockedRoute({ admin: true }, false), false)
  assert.equal(isLockedRoute({ auth: true, admin: true }, false), false)
})

test('authLocation: 현재 경로를 redirect 로 붙인다', () => {
  assert.deepEqual(authLocation('login', '/experiences/3?tab=a'), {
    path: '/login',
    query: { redirect: '/experiences/3?tab=a' },
  })
  assert.deepEqual(authLocation('signup', '/me'), { path: '/signup', query: { redirect: '/me' } })
})

test('authLocation: 다른 사이트·/login 경로는 redirect 를 붙이지 않는다', () => {
  assert.deepEqual(authLocation('login', '//evil.com'), { path: '/login' })
  assert.deepEqual(authLocation('login', 'https://evil.com'), { path: '/login' })
  assert.deepEqual(authLocation('login', '/login'), { path: '/login' })
  assert.deepEqual(authLocation('login', ''), { path: '/login' })
})

test('lockedPageInfo: 이름별 문구, 모르는 이름은 공통 문구', () => {
  assert.equal(lockedPageInfo('ExperienceList').title, '내 경험')
  assert.equal(lockedPageInfo('Nope').title, '회원 전용 화면')
  assert.equal(lockedPageInfo(undefined).placeholder, 'list')
})

test('가드는 meta.auth 를 로그인으로 보내지 않고, AppLayout 이 잠금 화면을 끼운다', async () => {
  const { readFileSync } = await import('node:fs')
  const router = readFileSync(new URL('../src/router/index.ts', import.meta.url), 'utf8')
  assert.match(router, /if \(to\.meta\.admin && !auth\.isLoggedIn\)/)
  assert.doesNotMatch(router, /to\.meta\.auth \|\| to\.meta\.admin/)
  const layout = readFileSync(
    new URL('../src/components/layout/AppLayout.vue', import.meta.url),
    'utf8',
  )
  assert.equal(layout.match(/<LockedPage v-if="isLocked"/g)?.length, 2)
})

test('회원 전용(meta.auth) 라우트 이름마다 잠금 문구가 있다', async () => {
  const { readFileSync, readdirSync } = await import('node:fs')
  const dir = new URL('../src/router/', import.meta.url)
  const names = []
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.ts'))) {
    const src = readFileSync(new URL(f, dir), 'utf8')
    for (const m of src.matchAll(/name: '(\w+)',[^}]*?meta: \{ auth: true/gs)) names.push(m[1])
  }
  assert.ok(names.length >= 20)
  for (const n of names) {
    if (n === 'Home') continue // 비회원 홈은 랜딩으로 간다
    assert.notEqual(lockedPageInfo(n).title, '회원 전용 화면', n)
  }
})

test('가입 완료 경로(프로필 저장·건너뛰기·자동 로그인 실패)가 redirect 를 이어 받는다', async () => {
  const { readFileSync } = await import('node:fs')
  const src = readFileSync(
    new URL('../src/features/account/composables/useSignup.ts', import.meta.url),
    'utf8',
  )
  assert.match(src, /safeRedirect\(route\.query\.redirect\)/)
  assert.doesNotMatch(src, /router\.replace\('\/'\)/)
})
