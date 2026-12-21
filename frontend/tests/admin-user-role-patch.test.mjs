import assert from 'node:assert/strict'
import test from 'node:test'
import { patchUserRole } from '../src/features/admin/adminUserRolePatch.ts'

const user = (id, role) => ({ id, loginId: `u${id}`, nickname: `n${id}`, role, createdAt: null })

test('표에 있는 회원의 역할만 바꾸고 원본 배열은 건드리지 않는다', () => {
  const users = [user(1, 'USER'), user(2, 'USER')]
  const next = patchUserRole(users, 2, 'MENTOR')
  assert.equal(next[1].role, 'MENTOR')
  assert.equal(next[0], users[0])
  assert.equal(users[1].role, 'USER')
})

test('표에 없는 회원이면 같은 배열을 돌려준다', () => {
  const users = [user(1, 'USER')]
  assert.equal(patchUserRole(users, 9, 'MENTOR'), users)
})

test('이미 같은 역할이거나 ADMIN 이면 바꾸지 않는다', () => {
  const users = [user(1, 'MENTOR'), user(2, 'ADMIN')]
  assert.equal(patchUserRole(users, 1, 'MENTOR'), users)
  assert.equal(patchUserRole(users, 2, 'MENTOR'), users)
})
