import assert from 'node:assert/strict'
import test from 'node:test'
import { isPublicRoute, loginGateTarget } from '../src/utils/accessGate.ts'

// 로그인 전용 접근(12/21): meta.public 인 화면만 비회원에게 열린다.
test('meta.public 이 아니면 비공개: 기본이 잠금이다', () => {
  assert.equal(isPublicRoute({ public: true }), true)
  assert.equal(isPublicRoute({}), false)
  assert.equal(isPublicRoute({ auth: true }), false)
  assert.equal(isPublicRoute({ public: 'yes' }), false)
})

test('비회원이 공개 화면에 오면 그대로 연다', () => {
  assert.equal(loginGateTarget({ public: true }, false, '/welcome'), null)
  assert.equal(loginGateTarget({ public: true, footerPage: 'terms' }, false, '/terms'), null)
  assert.equal(loginGateTarget({ public: true }, false, '/shared/abc123'), null)
})

test('비회원이 공개가 아닌 화면에 오면 로그인으로 보내고 돌아올 주소를 붙인다', () => {
  assert.deepEqual(loginGateTarget({}, false, '/jobs'), { path: '/login', query: { redirect: '/jobs' } })
  assert.deepEqual(loginGateTarget({ auth: true }, false, '/experiences/3?tab=a'), {
    path: '/login',
    query: { redirect: '/experiences/3?tab=a' },
  })
  assert.deepEqual(loginGateTarget({ admin: true }, false, '/admin/users'), {
    path: '/login',
    query: { redirect: '/admin/users' },
  })
})

test('홈(/)은 돌아올 주소 없이 로그인으로 보낸다(로그인 뒤 홈이 기본)', () => {
  assert.deepEqual(loginGateTarget({ auth: true }, false, '/'), { path: '/login' })
})

test('다른 사이트로 가는 주소는 redirect 로 붙이지 않는다', () => {
  assert.deepEqual(loginGateTarget({}, false, '//evil.com'), { path: '/login' })
})

test('회원이면 어느 화면이든 막지 않는다', () => {
  assert.equal(loginGateTarget({}, true, '/jobs'), null)
  assert.equal(loginGateTarget({ auth: true }, true, '/me'), null)
})
