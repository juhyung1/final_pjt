import assert from 'node:assert/strict'
import test from 'node:test'
import { hasNewMentorResult } from '../src/features/account/mentorApplicationForm.ts'

test('처음 보는 반려·승인·회수 알림이 있으면 true', () => {
  const known = new Set([1])
  for (const type of ['MENTOR_APPLICATION_REJECTED', 'MENTOR_ASSIGNED', 'MENTOR_REVOKED']) {
    assert.equal(hasNewMentorResult([{ id: 2, type }, { id: 1, type: 'COMMENT' }], known), true)
  }
})

test('이미 알던 알림이나 다른 종류 알림이면 false', () => {
  const known = new Set([1])
  assert.equal(hasNewMentorResult([{ id: 1, type: 'MENTOR_REVOKED' }], known), false)
  assert.equal(hasNewMentorResult([{ id: 3, type: 'AI_JOB_SUCCEEDED' }], known), false)
  assert.equal(hasNewMentorResult([], known), false)
})

test('승인·회수 알림만 역할 새로고침이 필요하다(반려는 역할이 안 바뀐다)', async () => {
  const { hasNewMentorRoleChange } = await import('../src/features/account/mentorApplicationForm.ts')
  const known = new Set([1])
  assert.equal(hasNewMentorRoleChange([{ id: 2, type: 'MENTOR_ASSIGNED' }], known), true)
  assert.equal(hasNewMentorRoleChange([{ id: 2, type: 'MENTOR_REVOKED' }], known), true)
  assert.equal(hasNewMentorRoleChange([{ id: 2, type: 'MENTOR_APPLICATION_REJECTED' }], known), false)
  assert.equal(hasNewMentorRoleChange([{ id: 1, type: 'MENTOR_ASSIGNED' }], known), false)
})
