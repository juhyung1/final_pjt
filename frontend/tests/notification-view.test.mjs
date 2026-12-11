import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  findUnreadAiJobNotices,
  formatNotificationTime,
  groupNotifications,
  readDividerId,
  serverSeconds,
  settleAiJobNotices,
  sharedItemIdFromHash,
  notificationActorLabel,
  notificationKind,
  notificationPeriod,
  notificationTarget,
  unreadAiJobNotices,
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

test('JOB_COMPARE 알림은 직무 목록(/jobs)으로 간다(a/b 직무 복원 불가, 임시)', () => {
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

test('화면이 결과를 받은 AI 작업의 안 읽은 완료·실패 알림만 고른다', () => {
  const base = { targetType: 'AI_JOB', readAt: null }
  const items = [
    { ...base, id: 1, type: 'AI_JOB_SUCCEEDED', targetId: 7 },
    { ...base, id: 2, type: 'AI_JOB_FAILED', targetId: 7 }, // 같은 작업을 다시 시도한 기록
    { ...base, id: 3, type: 'AI_JOB_SUCCEEDED', targetId: 8 }, // 다른 작업
    { ...base, id: 4, type: 'AI_JOB_SUCCEEDED', targetId: 7, readAt: '2026-12-06T10:00:00' }, // 이미 읽음
    { id: 5, type: 'TEAM_FEEDBACK', targetType: 'EXPERIENCE', targetId: 7, readAt: null }, // 대상 종류가 다름
    { id: 6, type: 'FOLLOWED', targetType: 'AI_JOB', targetId: 7, readAt: null }, // AI 알림 종류가 아님
  ]
  assert.deepEqual(
    unreadAiJobNotices(items, 7).map((n) => n.id),
    [1, 2],
  )
  assert.deepEqual(unreadAiJobNotices(items, 99), [])
  assert.deepEqual(unreadAiJobNotices(items, null), [])
  assert.deepEqual(unreadAiJobNotices(items, undefined), [])
})

test('처음 쪽에 없는 작업의 안 읽은 알림도 다음 쪽까지 훑어 찾는다', async () => {
  const notice = (id, jobId) => ({
    id,
    type: 'AI_JOB_SUCCEEDED',
    targetType: 'AI_JOB',
    targetId: jobId,
    readAt: null,
  })
  // 작업 1 의 알림(id 1)은 새 알림 7건에 밀려 둘째 쪽에 있다. 쪽 크기는 3.
  const all = [notice(9, 9), notice(8, 8), notice(7, 7), notice(6, 6), notice(1, 1)]
  const requested = []
  const fetchPage = async (page) => {
    requested.push(page)
    return { content: all.slice(page * 3, page * 3 + 3), totalElements: all.length }
  }
  const found = await findUnreadAiJobNotices(fetchPage, 1, 3)
  assert.deepEqual(
    found.map((n) => n.id),
    [1],
  )
  assert.deepEqual(requested, [0, 1])
  // 없는 작업이면 끝까지 보고 빈 배열
  requested.length = 0
  assert.deepEqual(await findUnreadAiJobNotices(fetchPage, 77, 3), [])
  assert.deepEqual(requested, [0, 1])
  // 작업 id 가 없으면 요청하지 않는다
  requested.length = 0
  assert.deepEqual(await findUnreadAiJobNotices(fetchPage, null, 3), [])
  assert.deepEqual(requested, [])
})

test('useAiJob: 완료 알림 읽음 처리는 서버가 끝났다고 알려 준 응답(applyJob)에서만 한다', () => {
  // useAiJob 은 `@/` 별칭과 vue 를 불러와 node 에서 직접 못 읽으므로 소스 문자열로 고정한다.
  const src = readFileSync(new URL('../src/composables/useAiJob.ts', import.meta.url), 'utf8')
  const failFn = src.slice(src.indexOf('function fail('), src.indexOf('function isFinished'))
  // fail 은 jobId.value 로 몰래 읽음 처리하지 않고, 호출한 쪽이 준 settleJobId 가 있을 때만 한다.
  assert.ok(!/announceAiJobFinished\(jobId\.value\)/.test(failFn))
  assert.ok(/settleJobId/.test(failFn))
  // 통신 오류 경로(접수·폴링·재시도·이어받기 실패)는 fail(toApiError(e)) 만 부르고 알림을 정리하지 않는다.
  const transport = src.match(/fail\(toApiError\(e\)\)/g) ?? []
  assert.equal(transport.length, 4)
  // 확정 실패 응답(job.status === FAILED)은 작업 id 를 넘긴다.
  assert.ok(
    /AI_JOB_FAILED', message: 'AI 응답을 받지 못했어요\.' \},\s*job\.id \?\? jobId\.value/.test(
      src,
    ),
  )
})

test('늦은 완료 알림 읽음 처리는 결과를 받은 시도가 끝나면(다시 시도·그만 기다리기·화면 떠남) 멈춘다', () => {
  const hook = readFileSync(new URL('../src/composables/useAiJob.ts', import.meta.url), 'utf8')
  const apply = hook.slice(hook.indexOf('function applyJob('), hook.indexOf('function fail('))
  // 결과를 받은 시점의 runToken 을 기억하고, 그 값이 바뀌면(reset·retry·resume·dispose 가 runToken 을 올린다) 유효하지 않다.
  assert.match(apply, /const attempt = runToken/)
  assert.match(apply, /const stillCurrent = \(\) => attempt === runToken/)
  assert.match(
    apply,
    /announceAiJobFinished\(job\.id \?\? jobId\.value, stillCurrent, 'SUCCEEDED', job\.finishedAt\)/,
  )
  assert.match(apply, /job\.id \?\? jobId\.value,\s*stillCurrent,\s*job\.finishedAt,/)
  const failFn = hook.slice(hook.indexOf('function fail('), hook.indexOf('function isFinished'))
  assert.match(
    failFn,
    /announceAiJobFinished\(settleJobId, stillCurrent, 'FAILED', settleFinishedAt\)/,
  )
  // runToken 을 올리는 곳: reset(start·open·cancel·discard), retry, resume, 화면 떠남
  assert.match(hook, /function reset\(\) \{[\s\S]*?runToken\+\+/)
  assert.match(hook, /onScopeDispose\(\(\) => \{[\s\S]*?runToken\+\+/)

  const notify = readFileSync(
    new URL('../src/features/notification/composables/useNotifications.ts', import.meta.url),
    'utf8',
  )
  const settle = notify.slice(
    notify.indexOf('async function settleAiJobNotice'),
    notify.indexOf('export function useNotifications'),
  )
  assert.match(settle, /const alive = \(\) => guard\.isCurrent\(generation\) && isCurrent\(\)/)
  // 조회(refresh) 뒤에 살아 있는지 보고, 대기 뒤·조회 뒤 확인은 settleAiJobNotices 가 한다(아래 테스트)
  assert.equal((settle.match(/if \(!alive\(\)\) return/g) ?? []).length, 1)
  assert.match(settle, /await settleAiJobNotices\(\{[\s\S]*?alive,/)
  assert.match(settle, /await settleAiJobNotices\(\{[\s\S]*?finishedAt,/)
  assert.doesNotMatch(settle, /guard\.isCurrent\(generation\)\) return/)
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
  assert.equal(notificationActorLabel({ actorNickname: '탈퇴한 사용자' }), '탈퇴한 사용자')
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

function aiNotice(id, type, readAt = null) {
  return { id, type, targetType: 'AI_JOB', targetId: 7, readAt }
}

function settleHarness({ lookups, alive = () => true, finishedAt }) {
  const waits = []
  const marked = []
  let calls = 0
  return {
    waits,
    marked,
    get calls() {
      return calls
    },
    run: (outcome) =>
      settleAiJobNotices({
        outcome,
        finishedAt,
        retryMs: [1200, 2500],
        alive,
        wait: async (ms) => {
          waits.push(ms)
        },
        lookup: async () => lookups[Math.min(calls++, lookups.length - 1)],
        markRead: async (notice) => {
          marked.push(notice.id)
        },
      }),
  }
}

test('옛 실패 알림만 먼저 보이고 다음 조회에서 성공 알림이 나타나면 둘 다 읽음 처리하고 끝난다', async () => {
  const oldFailure = aiNotice(1, 'AI_JOB_FAILED')
  const success = aiNotice(2, 'AI_JOB_SUCCEEDED')
  const h = settleHarness({ lookups: [[oldFailure], [oldFailure, success]] })
  await h.run('SUCCEEDED')
  assert.deepEqual(h.marked, [1, 1, 2]) // 옛 알림은 찾는 대로 읽고, 이번 결과의 알림도 읽는다
  assert.equal(h.calls, 2) // 이번 결과의 알림을 읽은 뒤에는 더 조회하지 않는다
  assert.deepEqual(h.waits, [1200])
})

test('이번 결과의 알림이 바로 있으면 한 번에 끝나고, 실패 재시도가 옛 실패 알림을 그대로 쓰면 그것으로 끝난다', async () => {
  const success = aiNotice(2, 'AI_JOB_SUCCEEDED')
  const a = settleHarness({ lookups: [[success]] })
  await a.run('SUCCEEDED')
  assert.deepEqual(a.marked, [2])
  assert.deepEqual(a.waits, [])
  const b = settleHarness({ lookups: [[aiNotice(1, 'AI_JOB_FAILED')]] })
  await b.run('FAILED')
  assert.deepEqual(b.marked, [1])
  assert.equal(b.calls, 1)
})

test('이번 결과의 알림을 끝내 못 찾으면 최대 대기 안에서만 다시 조회하고 멈춘다', async () => {
  const h = settleHarness({ lookups: [[aiNotice(1, 'AI_JOB_FAILED')]] })
  await h.run('SUCCEEDED')
  assert.equal(h.calls, 3) // 첫 조회 + 재조회 2번
  assert.deepEqual(h.waits, [1200, 2500])
  const none = settleHarness({ lookups: [[]] })
  await none.run('SUCCEEDED')
  assert.equal(none.calls, 3)
  assert.deepEqual(none.marked, [])
})

test('결과를 받은 시도가 끝나면(alive false) 다음 조회와 읽음 처리를 하지 않는다', async () => {
  let live = true
  const h = settleHarness({
    lookups: [[aiNotice(1, 'AI_JOB_FAILED')], [aiNotice(2, 'AI_JOB_SUCCEEDED')]],
    alive: () => live,
  })
  const done = h.run('SUCCEEDED')
  live = false
  await done
  assert.deepEqual(h.marked, [])
  assert.equal(h.calls, 1)
})

const FINISHED = '2026-12-12T10:00:05.400'
const timed = (id, type, createdAt) => ({ ...aiNotice(id, type), createdAt })

test('재시도한 작업이 또 실패하면 완료 시각보다 오래된 옛 실패 알림은 읽기만 하고, 새 실패 알림을 읽을 때 끝난다', async () => {
  const oldFailure = timed(1, 'AI_JOB_FAILED', '2026-12-12T09:58:10')
  const newFailure = timed(2, 'AI_JOB_FAILED', '2026-12-12T10:00:06')
  const h = settleHarness({
    lookups: [[oldFailure], [newFailure]],
    finishedAt: FINISHED,
  })
  await h.run('FAILED')
  assert.deepEqual(h.marked, [1, 2]) // 옛 알림을 읽고도 끝내지 않고, 새 알림을 읽은 뒤에 끝낸다
  assert.equal(h.calls, 2)
  assert.deepEqual(h.waits, [1200])
  // 새 알림이 끝내 안 생기면 최대 횟수까지만 다시 보고 멈춘다
  const never = settleHarness({ lookups: [[oldFailure]], finishedAt: FINISHED })
  await never.run('FAILED')
  assert.equal(never.calls, 3)
})

test('서버가 옛 실패 알림의 시각을 갱신해 완료 시각 이후가 되었으면 그 알림으로 끝난다', async () => {
  const refreshed = timed(1, 'AI_JOB_FAILED', '2026-12-12T10:00:05') // 같은 초(소수 초는 버린다)도 이번 결과다
  const h = settleHarness({ lookups: [[refreshed]], finishedAt: FINISHED })
  await h.run('FAILED')
  assert.deepEqual(h.marked, [1])
  assert.equal(h.calls, 1)
  assert.deepEqual(h.waits, [])
})

test('완료 시각이 없거나 읽을 수 없으면 type 만 본다(이전 서버)', async () => {
  for (const finishedAt of [undefined, null, '', 'garbage']) {
    const h = settleHarness({
      lookups: [[timed(1, 'AI_JOB_FAILED', '2020-01-01T00:00:00')]],
      finishedAt,
    })
    await h.run('FAILED')
    assert.equal(h.calls, 1)
  }
  // 완료 시각이 있는데 알림 시각을 못 읽으면 이번 결과로 확정하지 않는다
  const h = settleHarness({ lookups: [[aiNotice(1, 'AI_JOB_FAILED')]], finishedAt: FINISHED })
  await h.run('FAILED')
  assert.equal(h.calls, 3)
})

test('서버 시각 비교는 시간대 없는 문자열을 적힌 그대로 읽고 브라우저 시계는 쓰지 않는다', () => {
  assert.equal(serverSeconds('2026-12-12T10:00:05.400'), serverSeconds('2026-12-12T10:00:05'))
  assert.ok(serverSeconds('2026-12-12T10:00:06') > serverSeconds('2026-12-12T10:00:05.999'))
  assert.equal(serverSeconds('2026-12-12 10:00:05'), serverSeconds('2026-12-12T10:00:05'))
  assert.equal(serverSeconds('2026-12-12T10:00:05+09:00'), serverSeconds('2026-12-12T01:00:05Z'))
  assert.equal(serverSeconds(null), null)
  assert.equal(serverSeconds('어제'), null)
})
