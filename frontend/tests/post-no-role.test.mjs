import assert from 'node:assert/strict'
import test from 'node:test'
import { NO_ROLE_LABEL, NO_ROLE_QUERY, roleFilterParams } from '../src/utils/postRole.ts'

test('직무 무관 필터는 noJobRole=true 로 바뀐다', () => {
  assert.deepEqual(roleFilterParams(NO_ROLE_QUERY), { noJobRole: true })
})

test('직무 id 는 jobRoleId 로, 비었으면 아무것도 보내지 않는다', () => {
  assert.deepEqual(roleFilterParams('3'), { jobRoleId: '3' })
  assert.deepEqual(roleFilterParams(''), {})
})

test('직무 무관 표시 문구', () => {
  assert.equal(NO_ROLE_LABEL, '직무 무관')
})
