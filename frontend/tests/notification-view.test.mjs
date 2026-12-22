import assert from 'node:assert/strict'
import test from 'node:test'
import {
  formatNotificationTime,
  groupNotifications,
  readDividerId,
  sharedItemIdFromHash,
  notificationActorLabel,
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

test('날짜 구간은 오늘·어제·이번 주(2~6일 전)·이전이다', () => {
  assert.equal(notificationPeriod(ago(HOUR), NOW), '오늘')
  assert.equal(notificationPeriod(ago(DAY), NOW), '어제')
  assert.equal(notificationPeriod(ago(2 * DAY), NOW), '이번 주')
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
  assert.equal(notificationTarget({ targetType: 'UNKNOWN', targetId: 1 }), null)
})

const aiJob = (aiFeature, ids = {}) => ({
  targetType: 'AI_JOB',
  targetId: 31,
  aiFeature,
  postingId: null,
  experienceId: null,
  experimentId: null,
  ...ids,
})

test('AI 작업 알림은 aiFeature 별 결과 화면으로 간다', () => {
  assert.equal(notificationTarget(aiJob('BRIEFING')), '/analysis')
  assert.equal(notificationTarget(aiJob('EXPERIMENT')), '/experiments/proposals?aiJobId=31')
  assert.equal(
    notificationTarget(aiJob('RETRO', { experimentId: 4 })),
    '/experiments/4/retro?aiJobId=31',
  )
  assert.equal(notificationTarget(aiJob('SKILL_TAG', { experienceId: 7 })), '/experiences/7/edit')
  assert.equal(
    notificationTarget(aiJob('COVER_DRAFT', { postingId: 9 })),
    '/postings/9/cover-letter?aiJobId=31',
  )
  assert.equal(
    notificationTarget(aiJob('COVER_REVIEW', { postingId: 9 })),
    '/postings/9/cover-letter?tab=review&aiJobId=31',
  )
  assert.equal(
    notificationTarget(aiJob('POSTING_HELPER', { postingId: 9 })),
    '/postings/9?aiJobId=31',
  )
})

test('작업 id 가 숫자가 아니면 자소서·공고 도우미도 쿼리를 붙이지 않는다(첨삭은 탭만)', () => {
  const bad = { targetId: null, postingId: 9 }
  assert.equal(notificationTarget(aiJob('COVER_DRAFT', bad)), '/postings/9/cover-letter')
  assert.equal(
    notificationTarget(aiJob('COVER_REVIEW', bad)),
    '/postings/9/cover-letter?tab=review',
  )
  assert.equal(notificationTarget(aiJob('POSTING_HELPER', bad)), '/postings/9')
})

test('JOB_COMPARE 알림은 직무 고르기 화면(/jobs)으로 간다(a/b 직무 복원 불가, 임시)', () => {
  assert.equal(notificationTarget(aiJob('JOB_COMPARE')), '/jobs')
})

test('AI 작업 알림에 필요한 id 가 null 이면 RETRO 만 실험 목록으로, 나머지는 이동 없음이다', () => {
  assert.equal(notificationTarget(aiJob('RETRO')), '/experiments')
  assert.equal(notificationTarget(aiJob('SKILL_TAG')), null)
  assert.equal(notificationTarget(aiJob('COVER_DRAFT')), null)
  assert.equal(notificationTarget(aiJob('COVER_REVIEW')), null)
  assert.equal(notificationTarget(aiJob('POSTING_HELPER')), null)
})

test('id 가 0 이 아니라 null 일 때만 비어 있다고 본다', () => {
  assert.equal(
    notificationTarget(aiJob('RETRO', { experimentId: 0 })),
    '/experiments/0/retro?aiJobId=31',
  )
})

test('EXPERIMENT·RETRO 는 알림의 작업 id(targetId)를 aiJobId 쿼리로 싣고, 없으면 쿼리 없이 간다', () => {
  assert.equal(
    notificationTarget(aiJob('EXPERIMENT', { targetId: 77 })),
    '/experiments/proposals?aiJobId=77',
  )
  assert.equal(
    notificationTarget(aiJob('RETRO', { experimentId: 4, targetId: 77 })),
    '/experiments/4/retro?aiJobId=77',
  )
  assert.equal(
    notificationTarget(aiJob('EXPERIMENT', { targetId: null })),
    '/experiments/proposals',
  )
  assert.equal(
    notificationTarget(aiJob('RETRO', { experimentId: 4, targetId: undefined })),
    '/experiments/4/retro',
  )
  assert.equal(notificationTarget(aiJob('RETRO', { targetId: 77 })), '/experiments')
})

test('모르는 aiFeature·null aiFeature·필드가 없는 AI 알림은 이동 없음이다', () => {
  assert.equal(notificationTarget(aiJob('EXTRACT', { postingId: 9 })), null)
  assert.equal(notificationTarget(aiJob('SOMETHING_NEW')), null)
  assert.equal(notificationTarget(aiJob(null)), null)
  assert.equal(notificationTarget({ targetType: 'AI_JOB', targetId: 31 }), null)
})

test('AI_JOB 이 아닌 알림은 aiFeature·id 칸이 있어도 targetType 대로 간다', () => {
  assert.equal(
    notificationTarget({ targetType: 'EXPERIENCE', targetId: 7, aiFeature: 'BRIEFING' }),
    '/experiences/7',
  )
  assert.equal(
    notificationTarget({ targetType: 'POSTING', targetId: 9, postingId: 1, aiFeature: null }),
    '/postings/9',
  )
})

test('종류 표시는 Figma 라벨을 쓰고 모르는 종류는 기본 모양이다', () => {
  assert.equal(notificationKind('TEAM_FEEDBACK').label, '팀 피드백')
  assert.equal(notificationKind('AI_JOB_FAILED').label, 'AI 실패')
  assert.equal(notificationKind('DEADLINE_D1').label, '마감 D-1')
  assert.equal(notificationKind('MENTOR_ASSIGNED').label, '멘토 지정')
  assert.equal(notificationKind('COMMENT_REPLIED').label, '답글')
  assert.equal(notificationKind('SOMETHING_NEW').label, '알림')
})

test('벨 배지는 0 이면 없고 99 를 넘으면 99+ 이다', () => {
  assert.equal(unreadBadgeText(0), '')
  assert.equal(unreadBadgeText(2), '2')
  assert.equal(unreadBadgeText(99), '99')
  assert.equal(unreadBadgeText(120), '99+')
})

test('묶기는 어제 구간도 따로 만든다', () => {
  const items = [
    { id: 1, createdAt: ago(HOUR) },
    { id: 2, createdAt: ago(DAY) },
    { id: 3, createdAt: ago(3 * DAY) },
  ]
  assert.deepEqual(
    groupNotifications(items, NOW).map((g) => g.period),
    ['오늘', '어제', '이번 주'],
  )
})

test('읽음 구분선: 안 읽은 알림 뒤에 처음 나오는 읽은 알림 앞에만 둔다', () => {
  const unread = (id) => ({ id, readAt: null })
  const read = (id) => ({ id, readAt: '2026-12-06T00:00:00' })
  assert.equal(readDividerId([unread(1), unread(2), read(3), read(4)]), 3)
  assert.equal(readDividerId([unread(1), read(2), unread(3), read(4)]), 2)
  assert.equal(readDividerId([unread(1), unread(2)]), null)
  assert.equal(readDividerId([read(1), read(2)]), null)
  assert.equal(readDividerId([read(1), unread(2)]), null)
  assert.equal(readDividerId([]), null)
})

test('채택 알림은 경험 상세(주인만 열림)가 아니라 팀 화면의 그 기록 줄로 간다', () => {
  // 받는 사람은 피드백 작성자라 /experiences/{id} 는 404 이다. 옛 알림(대상 EXPERIENCE)도 type 으로 같은 곳으로 간다.
  assert.equal(
    notificationTarget({ type: 'FEEDBACK_ADOPTED', targetType: 'EXPERIENCE', targetId: 6 }),
    '/team#shared-6',
  )
  assert.ok(
    !notificationTarget({
      type: 'FEEDBACK_ADOPTED',
      targetType: 'EXPERIENCE',
      targetId: 6,
    }).startsWith('/experiences'),
  )
})

test('새 피드백 알림은 경험 상세의 팀 공유·피드백 카드로 간다', () => {
  assert.equal(
    notificationTarget({ type: 'TEAM_FEEDBACK', targetType: 'EXPERIENCE', targetId: 6 }),
    '/experiences/6#feedback',
  )
  // type 을 모르면 예전처럼 경험 상세
  assert.equal(notificationTarget({ targetType: 'EXPERIENCE', targetId: 6 }), '/experiences/6')
})

test('알림 줄의 행위자 이름은 있으면 보이고 없으면 비어 있다', () => {
  assert.equal(notificationActorLabel({ actorNickname: '운영자' }), '운영자')
  assert.equal(notificationActorLabel({ actorNickname: '탈퇴한 사용자' }), '탈퇴한 회원')
  assert.equal(notificationActorLabel({ actorNickname: null }), '')
})

test('팀 화면 해시에서 공유 줄의 경험 id 를 읽는다', () => {
  assert.equal(sharedItemIdFromHash('#shared-42'), 42)
  assert.equal(sharedItemIdFromHash('#feedback'), null)
  assert.equal(sharedItemIdFromHash('#shared-'), null)
  assert.equal(sharedItemIdFromHash('#shared-4x'), null)
  assert.equal(sharedItemIdFromHash(''), null)
})

test('알림 해시로 공유 줄에 들어오면, 이미 불러온 피드백이 있어도 다시 받는다', async () => {
  const { readFileSync } = await import('node:fs')
  const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
  const item = read('src/components/team/TeamSharedItem.vue')
  const fn = item.match(/async function revealIfTargeted\(\) \{([\s\S]*?)\n\}/)?.[1] ?? ''
  assert.match(fn, /f\.openAndRefresh\(\)/)
  // 펼침 상태에 따라 건너뛰는 분기(`if (!open.value) f.toggle()`)가 없어야 캐시가 남지 않는다
  assert.doesNotMatch(fn, /f\.toggle\(\)/)
  const composable = read('src/features/team/composables/useSharedFeedback.ts')
  const body = composable.match(/function openAndRefresh\(\) \{([\s\S]*?)\n {2}\}/)?.[1] ?? ''
  assert.match(body, /open\.value = true/)
  assert.match(body, /load\(\)/)
  assert.doesNotMatch(body, /if \(/)
})

test('멘토 지정 알림은 내 프로필(USER)로 이동한다', () => {
  assert.equal(notificationTarget({ type: 'MENTOR_ASSIGNED', targetType: 'USER', targetId: 9 }), '/users/9')
})
