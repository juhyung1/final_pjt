import assert from 'node:assert/strict'
import test from 'node:test'
import { lastMentorPage } from '../src/features/admin/mentorApplicationPaging.ts'

test('마지막 쪽 번호는 0부터 센다', () => {
  assert.equal(lastMentorPage(0, 20), 0)
  assert.equal(lastMentorPage(20, 20), 0)
  assert.equal(lastMentorPage(21, 20), 1)
  assert.equal(lastMentorPage(100, 20), 4)
  assert.equal(lastMentorPage(5, 0), 0)
})
