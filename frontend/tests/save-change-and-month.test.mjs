import assert from 'node:assert/strict'
import test from 'node:test'
import { nicknameKey, profileKey, roleIdsKey } from '../src/features/account/changeKeys.ts'
import { emptyProfileForm } from '../src/features/account/profileForm.ts'
import { clampMonth, shiftMonth } from '../src/utils/calendar.ts'

test('저장 버튼: 닉네임의 앞뒤 공백만 다른 것은 바뀐 것이 아니다', () => {
  assert.equal(nicknameKey('  지니 '), nicknameKey('지니'))
  assert.notEqual(nicknameKey('지니2'), nicknameKey('지니'))
})

test('저장 버튼: 프로필은 보낼 본문이 같으면 바뀐 것이 아니다', () => {
  const saved = { ...emptyProfileForm(), weeklyMinutes: 90, projectName: '팀 프로젝트' }
  assert.equal(profileKey({ ...saved, weeklyMinutes: '90' }), profileKey(saved))
  assert.notEqual(profileKey({ ...saved, weeklyMinutes: '' }), profileKey(saved))
  assert.notEqual(profileKey({ ...saved, projectName: '' }), profileKey(saved))
})

test('저장 버튼: 관심 직무는 고른 순서가 달라도 같다', () => {
  assert.equal(roleIdsKey([3, 1, 2]), roleIdsKey([1, 2, 3]))
  assert.notEqual(roleIdsKey([1, 2]), roleIdsKey([1, 2, 3]))
  assert.equal(roleIdsKey([]), '')
})

test('공고 달력: 이번 달보다 앞으로는 가지 않는다', () => {
  assert.equal(clampMonth(shiftMonth('2026-12', -1), '2026-12'), '2026-12')
  assert.equal(clampMonth('2025-01', '2026-12'), '2026-12')
  assert.equal(clampMonth(shiftMonth('2026-12', 1), '2026-12'), '2027-01')
})
