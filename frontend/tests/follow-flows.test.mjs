import assert from 'node:assert/strict'
import test from 'node:test'
import { optimisticFollow, toggleFollow } from '../src/features/follow/followFlows.ts'

const codeOf = (error) => (error && error.code) || ''

function setup({ current, wantFollow, follow, unfollow }) {
  const seen = []
  const run = toggleFollow({
    current,
    wantFollow,
    follow:
      follow ??
      (async () => ({ userId: 3, following: true, followerCount: 10, followingCount: 1 })),
    unfollow: unfollow ?? (async () => undefined),
    apply: (state) => seen.push(state),
    errorCode: codeOf,
  })
  return { seen, run }
}

test('팔로우하면 팔로워 수가 먼저 하나 늘고 서버 값으로 맞춰진다', async () => {
  const { seen, run } = setup({ current: { following: false, followerCount: 9 }, wantFollow: true })
  assert.deepEqual(await run, { outcome: 'done' })
  assert.deepEqual(seen, [
    { following: true, followerCount: 10 },
    { following: true, followerCount: 10 },
  ])
})

test('취소하면 팔로워 수가 하나 줄고 0 아래로 내려가지 않는다', async () => {
  assert.deepEqual(optimisticFollow({ following: true, followerCount: 5 }, false), {
    following: false,
    followerCount: 4,
  })
  assert.deepEqual(optimisticFollow({ following: true, followerCount: 0 }, false).followerCount, 0)
  // 이미 같은 상태면 그대로다
  const same = { following: true, followerCount: 5 }
  assert.equal(optimisticFollow(same, true), same)
})

test('서버가 거절하면 눌렀을 때의 상태로 되돌리고 원인을 돌려준다', async () => {
  const boom = Object.assign(new Error('x'), { code: 'USER_NOT_FOUND' })
  const { seen, run } = setup({
    current: { following: false, followerCount: 9 },
    wantFollow: true,
    follow: async () => {
      throw boom
    },
  })
  const result = await run
  assert.deepEqual(result, { outcome: 'failed', error: boom })
  assert.deepEqual(seen.at(-1), { following: false, followerCount: 9 })
})

test('취소 요청이 실패해도 팔로우 중으로 되돌린다', async () => {
  const { seen, run } = setup({
    current: { following: true, followerCount: 9 },
    wantFollow: false,
    unfollow: async () => {
      throw new Error('network')
    },
  })
  assert.equal((await run).outcome, 'failed')
  assert.deepEqual(seen, [
    { following: false, followerCount: 8 },
    { following: true, followerCount: 9 },
  ])
})

test('이미 팔로우한 회원이면(409) 팔로우 중으로 두고 already 를 돌려준다', async () => {
  const { seen, run } = setup({
    current: { following: false, followerCount: 9 },
    wantFollow: true,
    follow: async () => {
      throw Object.assign(new Error('dup'), { code: 'ALREADY_FOLLOWING' })
    },
  })
  assert.deepEqual(await run, { outcome: 'already' })
  assert.deepEqual(seen.at(-1), { following: true, followerCount: 9 })
})
