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

test('authLocation: 로그인 <-> 가입 링크가 ?redirect 값(문자열·배열)을 검증해 이어 준다', () => {
  assert.deepEqual(authLocation('signup', '/experiences/new'), {
    path: '/signup',
    query: { redirect: '/experiences/new' },
  })
  assert.deepEqual(authLocation('login', ['/me', '/x']), {
    path: '/login',
    query: { redirect: '/me' },
  })
  assert.deepEqual(authLocation('signup', undefined), { path: '/signup' })
  assert.deepEqual(authLocation('signup', '//evil.com'), { path: '/signup' })
})

test('로그인·가입 화면의 서로 가는 링크가 authLocation 으로 redirect 를 이어 준다', async () => {
  const { readFileSync } = await import('node:fs')
  const login = readFileSync(new URL('../src/views/auth/LoginView.vue', import.meta.url), 'utf8')
  const signup = readFileSync(
    new URL('../src/features/account/components/SignupAccountForm.vue', import.meta.url),
    'utf8',
  )
  assert.match(login, /authLocation\('signup', route\.query\.redirect\)/)
  assert.match(login, /:to="signupTo"/)
  assert.doesNotMatch(login, /to="\/signup"/)
  assert.match(signup, /authLocation\('login', route\.query\.redirect\)/)
  assert.match(signup, /:to="loginTo"/)
  assert.doesNotMatch(signup, /to="\/login"/)
})

test('lockedPageInfo: 이름별 문구, 모르는 이름은 공통 문구', () => {
  assert.equal(lockedPageInfo('ExperienceList').title, '내 경험')
  assert.equal(lockedPageInfo('Nope').title, '회원 전용 화면')
  assert.equal(lockedPageInfo(undefined).placeholder, 'list')
})

test('로그인 전용(12/21): 가드가 공개가 아닌 화면을 로그인으로 보내고, AppLayout 은 잠금 화면을 끼우지 않는다', async () => {
  const { readFileSync } = await import('node:fs')
  const router = readFileSync(new URL('../src/router/index.ts', import.meta.url), 'utf8')
  assert.match(router, /loginGateTarget\(to\.meta, auth\.isLoggedIn, to\.fullPath\)/)
  const layout = readFileSync(
    new URL('../src/components/layout/AppLayout.vue', import.meta.url),
    'utf8',
  )
  assert.doesNotMatch(layout, /<LockedPage/)
})

test('공개 화면(meta.public)은 첫 화면·로그인·가입(구글 포함)·비밀번호 찾기·재설정·약관·공유 링크·권한 없음·404 뿐이다', async () => {
  const { readFileSync } = await import('node:fs')
  const router = readFileSync(new URL('../src/router/index.ts', import.meta.url), 'utf8')
  const publicNames = [...router.matchAll(/name: '(\w+)',[^}]*?meta: \{[^}]*public: true/gs)].map(
    (m) => m[1],
  )
  assert.deepEqual(publicNames.sort(), [
    'FindPassword',
    'Forbidden',
    'GoogleSignup',
    'Landing',
    'Login',
    'NotFound',
    'ResetPassword',
    'SharedResult',
    'Signup',
  ])
  // 하단 안내 글(약관 등)은 목록에서 만들어서 따로 확인한다
  assert.match(router, /meta: \{ footerPage: page\.key, public: true \}/)
  // 다른 라우트 파일에는 공개 화면이 없다
  for (const f of ['communityRoutes', 'coverLetterRoutes', 'scheduleRoutes', 'githubRoutes']) {
    assert.doesNotMatch(
      readFileSync(new URL(`../src/router/${f}.ts`, import.meta.url), 'utf8'),
      /public: true/,
      f,
    )
  }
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
