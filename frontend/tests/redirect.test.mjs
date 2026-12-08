import assert from 'node:assert/strict'
import test from 'node:test'
import { safeRedirect } from '../src/utils/redirect.ts'

test('safeRedirect: 같은 사이트 경로는 그대로(쿼리·해시 포함)', () => {
  assert.equal(safeRedirect('/experiences/3?tab=a#top'), '/experiences/3?tab=a#top')
  assert.equal(safeRedirect('/'), '/')
})

test('safeRedirect: 다른 사이트·프로토콜 상대 주소는 막는다', () => {
  assert.equal(safeRedirect('//evil.com'), '/')
  assert.equal(safeRedirect('/\\evil.com'), '/')
  assert.equal(safeRedirect('https://evil.com'), '/')
  assert.equal(safeRedirect('javascript:alert(1)'), '/')
  assert.equal(safeRedirect('evil'), '/')
})

test('safeRedirect: /login 으로 되돌아가는 값은 막는다', () => {
  assert.equal(safeRedirect('/login'), '/')
  assert.equal(safeRedirect('/login?redirect=/me'), '/')
  assert.equal(safeRedirect('/login#x'), '/')
  assert.equal(safeRedirect('/loginhelp'), '/loginhelp')
})

test('safeRedirect: 문자열이 아니거나 비면 fallback, 배열은 첫 값', () => {
  assert.equal(safeRedirect(undefined), '/')
  assert.equal(safeRedirect(null, '/home'), '/home')
  assert.equal(safeRedirect(['/me', '/x']), '/me')
  assert.equal(safeRedirect('/a\nb'), '/')
})
