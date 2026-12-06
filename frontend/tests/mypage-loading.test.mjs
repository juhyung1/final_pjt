import assert from 'node:assert/strict'
import test from 'node:test'
import { loadMyPage } from '../src/features/account/loadMyPage.ts'

function deferred() {
  let resolve, reject
  const promise = new Promise((yes, no) => {
    resolve = yes
    reject = no
  })
  return { promise, resolve, reject }
}

test('직무 조회 실패와 무관하게 회원·프로필 성공을 반영하고 실패한 직무는 저장 준비 상태가 되지 않는다', async () => {
  const account = deferred(),
    profile = deferred(),
    roles = deferred()
  const state = { accountLoaded: false, profileLoaded: false, rolesLoaded: false, errors: 0 }
  const done = loadMyPage({
    loadAccount: () => account.promise,
    loadProfile: () => profile.promise,
    loadRoles: () => roles.promise,
    onAccount: ({ data }) => {
      state.account = data
      state.accountLoaded = true
    },
    onProfile: ({ data }) => {
      state.profile = data
      state.profileLoaded = true
    },
    onRoles: (data) => {
      state.roles = data
      state.rolesLoaded = true
    },
    onError: () => {
      state.errors++
    },
  })
  assert.equal(state.accountLoaded || state.profileLoaded || state.rolesLoaded, false)
  account.resolve({ data: { nickname: 'existing', jobRoleIds: [1] } })
  profile.resolve({ data: { weeklyMinutes: 120 } })
  roles.reject(new Error('unavailable'))
  await done
  assert.deepEqual(state, {
    accountLoaded: true,
    profileLoaded: true,
    rolesLoaded: false,
    errors: 1,
    account: { nickname: 'existing', jobRoleIds: [1] },
    profile: { weeklyMinutes: 120 },
  })
})
