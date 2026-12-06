import assert from 'node:assert/strict'
import test from 'node:test'
import { createFollowStore } from '../src/api/mock/followStore.js'

const users = { 2: { nickname: '나' }, 3: { nickname: '민지' }, 4: { nickname: '지훈' } }
const make = (seeds = []) => createFollowStore({ users, seeds })

test('팔로우하면 201 과 함께 상태와 수를 주고 프로필에도 반영된다', () => {
  const store = make()
  const created = store.follow(2, 3)
  assert.equal(created.status, 201)
  assert.deepEqual(created.data, {
    userId: 3,
    following: true,
    followerCount: 1,
    followingCount: 0,
  })
  const profile = store.profile(2, 3).data
  assert.equal(profile.following, true)
  assert.equal(profile.me, false)
  assert.equal(profile.followerCount, 1)
})

test('이미 팔로우하면 409 ALREADY_FOLLOWING, 나 자신은 409 SELF_FOLLOW', () => {
  const store = make([[2, 3]])
  assert.equal(store.follow(2, 3).data.code, 'ALREADY_FOLLOWING')
  assert.equal(store.follow(2, 2).data.code, 'SELF_FOLLOW')
  assert.equal(store.profile(2, 2).data.me, true)
})

test('없는 회원은 404, 취소는 이미 취소돼 있어도 204', () => {
  const store = make([[2, 3]])
  assert.equal(store.follow(2, 99).status, 404)
  assert.equal(store.unfollow(2, 3).status, 204)
  assert.equal(store.unfollow(2, 3).status, 204)
  assert.equal(store.profile(2, 3).data.following, false)
  assert.equal(store.profile(2, 99).status, 404)
})

test('팔로워·팔로잉 목록은 최근 팔로우 순이고 쪽과 크기를 검사한다', () => {
  const store = make([
    [2, 3],
    [4, 3],
    [3, 4],
  ])
  const followers = store.list('followers', 3).data
  assert.deepEqual(
    followers.content.map((u) => u.nickname),
    ['지훈', '나'],
  )
  assert.equal(followers.totalElements, 2)
  assert.deepEqual(
    store.list('followings', 3).data.content.map((u) => u.id),
    [4],
  )
  assert.equal(store.list('followers', 3, { size: 51 }).data.code, 'INVALID_PAGE')
  assert.equal(store.list('followers', 3, { page: 1, size: 1 }).data.content.length, 1)
  assert.equal(store.list('followers', 99).status, 404)
})
