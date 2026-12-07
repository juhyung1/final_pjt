import assert from 'node:assert/strict'
import test from 'node:test'
import { handleNotificationRequest, noteMockJobFinished } from '../src/api/mock/notifications.js'

const call = (method, url, params) =>
  handleNotificationRequest({ method, url, params, loggedIn: true })

test('비로그인은 401, 알림이 아닌 경로는 null 이다', () => {
  assert.equal(
    handleNotificationRequest({ method: 'get', url: '/notifications', loggedIn: false }).status,
    401,
  )
  assert.equal(call('get', '/home'), null)
})

test('목록은 최신순으로 쪽을 나누고 size 범위를 검사한다', () => {
  const first = call('get', '/notifications', { page: 0, size: 7 })
  assert.equal(first.data.content.length, 7)
  assert.ok(first.data.totalElements >= 12)
  const times = first.data.content.map((n) => n.createdAt)
  assert.deepEqual([...times].sort().reverse(), times)
  assert.equal(call('get', '/notifications', { size: 51 }).status, 400)
})

test('읽음 처리는 안 읽은 수를 줄이고 모두 읽음은 건수를 돌려준다', () => {
  const before = call('get', '/notifications/unread-count').data.count
  assert.ok(before >= 3)
  const target = call('get', '/notifications', { size: 1 }).data.content[0]
  assert.equal(call('patch', `/notifications/${target.id}/read`).status, 200)
  assert.equal(call('get', '/notifications/unread-count').data.count, before - 1)
  assert.equal(call('patch', '/notifications/9999/read').status, 404)
  assert.equal(call('patch', '/notifications/read-all').data.updatedCount, before - 1)
  assert.equal(call('get', '/notifications/unread-count').data.count, 0)
})

test('AI 작업이 끝났다고 처음 알려 줄 때만 알림이 하나 생긴다', () => {
  const job = { id: 77, feature: 'BRIEFING' }
  noteMockJobFinished(job, { status: 'RUNNING' })
  assert.equal(call('get', '/notifications/unread-count').data.count, 0)
  noteMockJobFinished(job, { status: 'SUCCEEDED' })
  noteMockJobFinished(job, { status: 'SUCCEEDED' })
  assert.equal(call('get', '/notifications/unread-count').data.count, 1)
  assert.equal(call('get', '/notifications', { size: 1 }).data.content[0].type, 'AI_JOB_SUCCEEDED')
})

test('mock 알림 응답은 AI 칸을 항상 싣고 AI_JOB 만 aiFeature 를 채운다', () => {
  const all = call('get', '/notifications', { size: 50 }).data.content
  for (const n of all) {
    for (const key of [
      'aiFeature',
      'snapshotId',
      'jobRoleId',
      'postingId',
      'experienceId',
      'experimentId',
    ])
      assert.ok(key in n, `${key} 없음`)
    assert.equal(n.aiFeature !== null, n.targetType === 'AI_JOB')
  }
  const job = { id: 88, feature: 'COVER_DRAFT', postingId: 5, body: { postingId: 5 } }
  noteMockJobFinished(job, { status: 'SUCCEEDED' })
  const made = call('get', '/notifications', { size: 1 }).data.content[0]
  assert.equal(made.aiFeature, 'COVER_DRAFT')
  assert.equal(made.postingId, 5)
  assert.equal(made.experimentId, null)
})
