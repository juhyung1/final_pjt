import assert from 'node:assert/strict'
import test from 'node:test'
import {
  formatNotificationTime,
  groupNotifications,
  notificationKind,
  notificationPeriod,
  notificationTarget,
  unreadBadgeText,
} from '../src/features/notification/notificationView.ts'

// 기준 시각: 2026-12-06(일) 15:00 (브라우저 현재 시간대로 만든 Date)
const NOW = new Date(2026, 11, 6, 15, 0, 0)
const ago = (ms) => new Date(NOW.getTime() - ms).toISOString()
const MINUTE = 60 * 1000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

test('시간 표시는 방금·분·시간·어제·날짜 순이다', () => {
  assert.equal(formatNotificationTime(ago(20 * 1000), NOW), '방금')
  assert.equal(formatNotificationTime(ago(5 * MINUTE), NOW), '5분 전')
  assert.equal(formatNotificationTime(ago(HOUR + 3 * MINUTE), NOW), '1시간 전')
  assert.equal(formatNotificationTime(ago(DAY), NOW), '어제')
  assert.equal(formatNotificationTime(ago(4 * DAY), NOW), '12월 2일')
})

test('날짜 구간은 오늘·이번 주(7일 미만)·이전이다', () => {
  assert.equal(notificationPeriod(ago(HOUR), NOW), '오늘')
  assert.equal(notificationPeriod(ago(DAY), NOW), '이번 주')
  assert.equal(notificationPeriod(ago(6 * DAY), NOW), '이번 주')
  assert.equal(notificationPeriod(ago(7 * DAY), NOW), '이전')
})

test('묶기는 최신순을 지키고 빈 구간을 뺀다', () => {
  const items = [
    { id: 1, createdAt: ago(HOUR) },
    { id: 2, createdAt: ago(2 * HOUR) },
    { id: 3, createdAt: ago(10 * DAY) },
  ]
  const groups = groupNotifications(items, NOW)
  assert.deepEqual(
    groups.map((g) => [g.period, g.items.map((i) => i.id)]),
    [
      ['오늘', [1, 2]],
      ['이전', [3]],
    ],
  )
})

test('이동 경로는 targetType 으로 만들고 모르는 값은 null 이다', () => {
  assert.equal(notificationTarget({ targetType: 'EXPERIENCE', targetId: 7 }), '/experiences/7')
  assert.equal(notificationTarget({ targetType: 'POST', targetId: 3 }), '/community/3')
  assert.equal(notificationTarget({ targetType: 'USER', targetId: 15 }), '/users/15')
  assert.equal(notificationTarget({ targetType: 'TEAM', targetId: 2 }), '/team')
  assert.equal(notificationTarget({ targetType: 'POSTING', targetId: 9 }), '/postings/9')
  assert.equal(notificationTarget({ targetType: 'AI_JOB', targetId: 31 }), '/analysis')
  assert.equal(notificationTarget({ targetType: 'UNKNOWN', targetId: 1 }), null)
})

test('종류 표시는 Figma 라벨을 쓰고 모르는 종류는 기본 모양이다', () => {
  assert.equal(notificationKind('TEAM_FEEDBACK').label, '팀 피드백')
  assert.equal(notificationKind('AI_JOB_FAILED').label, 'AI 실패')
  assert.equal(notificationKind('DEADLINE_D1').label, '마감 D-1')
  assert.equal(notificationKind('SOMETHING_NEW').label, '알림')
})

test('벨 배지는 0 이면 없고 99 를 넘으면 99+ 이다', () => {
  assert.equal(unreadBadgeText(0), '')
  assert.equal(unreadBadgeText(2), '2')
  assert.equal(unreadBadgeText(99), '99')
  assert.equal(unreadBadgeText(120), '99+')
})
