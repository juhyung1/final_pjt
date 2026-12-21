import assert from 'node:assert/strict'
import test from 'node:test'
import {
  arrivalToast,
  findFreshArrival,
  isAiJobNotification,
  isFreshArrival,
} from '../src/features/notification/notificationArrival.ts'

const item = (id, over = {}) => ({
  id,
  type: 'POST_COMMENT',
  targetType: 'POST',
  targetId: 5,
  actorId: 2,
  actorNickname: '도윤',
  message: '내 글에 새 댓글이 달렸어요.',
  readAt: null,
  createdAt: '2026-12-21T10:00:00',
  ...over,
})

test('이전에 못 본 안 읽은 알림만 새 알림이다', () => {
  const known = new Set([1, 2])
  assert.equal(isFreshArrival(item(3), known), true)
  assert.equal(isFreshArrival(item(2), known), false)
  assert.equal(isFreshArrival(item(4, { readAt: '2026-12-21T10:01:00' }), known), false)
})

test('처음 읽을 때(아는 알림이 없을 때)는 예전 알림을 새 알림으로 보지 않는다', () => {
  assert.equal(findFreshArrival([item(9), item(8)], new Set()), null)
})

test('새로 생긴 알림 중 가장 최근 안 읽은 것을 고른다', () => {
  const list = [item(7, { readAt: 'x' }), item(6), item(5), item(1)]
  assert.equal(findFreshArrival(list, new Set([1]))?.id, 6)
  assert.equal(findFreshArrival([item(1)], new Set([1])), null)
})

test('AI 작업 알림만 목록을 다시 읽어 확인한다', () => {
  assert.equal(isAiJobNotification({ type: 'AI_JOB_SUCCEEDED' }), true)
  assert.equal(isAiJobNotification({ type: 'AI_JOB_FAILED' }), true)
  assert.equal(isAiJobNotification({ type: 'MENTOR_ASSIGNED' }), false)
})

test('토스트는 오른쪽 위에 뜨고 알림이 가리키는 곳으로 이동하며 누르면 콜백을 부른다', () => {
  let opened = 0
  const toast = arrivalToast(item(3), () => (opened += 1))
  assert.equal(toast.placement, 'top-right')
  assert.equal(toast.title, '내 글에 새 댓글이 달렸어요.')
  assert.equal(toast.to, '/community/5')
  toast.onOpen()
  assert.equal(opened, 1)
})

test('멘토 알림 이동: 지정·해제는 프로필, 반려는 마이페이지 신청 카드', () => {
  assert.equal(
    arrivalToast(item(1, { type: 'MENTOR_REVOKED', targetType: 'USER', targetId: 8 })).to,
    '/users/8',
  )
  assert.equal(
    arrivalToast(
      item(2, { type: 'MENTOR_APPLICATION_REJECTED', targetType: 'MENTOR_APPLICATION', targetId: 3 }),
    ).to,
    '/me#mentor-apply',
  )
})
