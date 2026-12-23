import assert from 'node:assert/strict'
import test from 'node:test'
import { requirementGroups } from '../src/features/admin/requirementGroups.ts'
import { roleLabel, withRo } from '../src/features/admin/adminUserText.ts'
import { accountLabel } from '../src/utils/accountLabel.ts'

test('검수 항목은 떨어져 있어도 공고별로 묶고, 받은 순서를 지킨다', () => {
  const item = (id, postingId) => ({
    id,
    postingId,
    postingTitle: `공고${postingId}`,
    company: '회사',
  })
  const groups = requirementGroups([item(1, 7), item(2, 3), item(3, 7)])
  assert.deepEqual(
    groups.map((g) => [g.postingId, g.title, g.items.map((i) => i.id)]),
    [
      [7, '공고7', [1, 3]],
      [3, '공고3', [2]],
    ],
  )
  assert.deepEqual(requirementGroups([]), [])
})

test('회원 표: 구글 회원은 내부 아이디 대신 "구글 계정", 권한은 한글이다', () => {
  assert.equal(accountLabel('google_a1b2c3'), '구글 계정')
  assert.equal(accountLabel('minji'), 'minji')
  assert.deepEqual(['USER', 'MENTOR', 'ADMIN'].map(roleLabel), ['회원', '멘토', '운영자'])
  assert.equal(withRo('회원'), '회원으로')
  assert.equal(withRo('멘토'), '멘토로')
})
