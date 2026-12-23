// 알림(API 명세 2.15)의 mock 응답: GET /notifications · GET /notifications/unread-count · PATCH /notifications/{id}/read · PATCH /notifications/read-all.
// 응답 모양은 백엔드 NotificationItem 과 같고 api/notifications.ts 가 읽는다. 값은 모두 가짜이고 새로고침하면 처음 상태로 돌아간다.
// 실제 서버는 AI 작업이 끝나면 알림 행을 만든다. mock 도 같은 흐름으로, 작업이 끝났다고 처음 응답할 때 알림 하나를 더한다(noteMockJobFinished).
import { parsePageSize } from './pageParams.js'

const MINUTE = 60 * 1000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

// 이 화면 값은 Figma S-38(알림 목록) 프레임의 문구를 따랐다.
const SEED = [
  [
    1,
    'TEAM_FEEDBACK',
    'EXPERIENCE',
    1,
    '민지',
    '민지님이 「API 계약 실험」에 팀 피드백을 남겼어요',
    5 * MINUTE,
    false,
  ],
  [2, 'AI_JOB_SUCCEEDED', 'AI_JOB', 1, null, '직무 분석 결과가 준비됐어요', 32 * MINUTE, false],
  [
    3,
    'AI_JOB_FAILED',
    'AI_JOB',
    2,
    null,
    '직무 분석을 만들지 못했어요. 다시 시도해 주세요',
    HOUR,
    false,
  ],
  [
    4,
    'DEADLINE_D1',
    'POSTING',
    1,
    null,
    '「파인워크 백엔드 인턴」 지원 마감이 내일이에요',
    3 * HOUR,
    true,
  ],
  [
    5,
    'POST_COMMENT',
    'POST',
    1,
    '도윤',
    '도윤님이 내 글 「포트폴리오 질문」에 댓글을 달았어요',
    DAY + 2 * HOUR,
    true,
  ],
  [
    6,
    'TEAM_JOINED',
    'TEAM',
    1,
    '서연',
    '서연님이 「백엔드 스터디」 팀에 합류했어요',
    3 * DAY,
    true,
  ],
  [7, 'FOLLOWED', 'USER', 3, '하린', '하린님이 나를 팔로우했어요', 4 * DAY, true],
  [
    8,
    'FEEDBACK_ADOPTED',
    'EXPERIENCE',
    1,
    '지후',
    '지후님이 내 피드백을 채택했어요',
    9 * DAY,
    true,
  ],
  [
    9,
    'POST_COMMENT',
    'POST',
    2,
    '수아',
    '수아님이 내 글 「면접 후기」에 댓글을 달았어요',
    11 * DAY,
    true,
  ],
  [
    10,
    'TEAM_FEEDBACK',
    'EXPERIENCE',
    2,
    '민지',
    '민지님이 「테스트 작성 실험」에 팀 피드백을 남겼어요',
    13 * DAY,
    true,
  ],
  // 팀 초대장. targetId 는 mock 팀 번호(1 = TESTTEAM)이고, 알림 줄에서 수락·거절할 수 있다.
  [
    13,
    'TEAM_INVITED',
    'TEAM',
    1,
    '다른사용자(테스트)',
    "'(테스트) 백엔드 스터디' 팀에 초대받았어요.",
    14 * DAY,
    true,
  ],
  [11, 'FOLLOWED', 'USER', 4, '유진', '유진님이 나를 팔로우했어요', 15 * DAY, true],
  [
    12,
    'DEADLINE_D1',
    'POSTING',
    2,
    null,
    '「브릿지소프트 QA 엔지니어」 지원 마감이 내일이에요',
    17 * DAY,
    true,
  ],
]

let store = null
let nextId = SEED.length + 1
const notedJobs = new Set()

/** 응답의 끝 여섯 칸. AI_JOB 알림이 아니면 모두 null. */
function aiFields(aiFeature, ids = {}) {
  return {
    aiFeature,
    snapshotId: ids.snapshotId ?? null,
    jobRoleId: ids.jobRoleId ?? null,
    postingId: ids.postingId ?? null,
    experienceId: ids.experienceId ?? null,
    experimentId: ids.experimentId ?? null,
  }
}

function build() {
  const now = Date.now()
  return SEED.map(([id, type, targetType, targetId, actorNickname, message, ago, read]) => ({
    id,
    type,
    targetType,
    targetId,
    actorId: actorNickname ? id + 10 : null,
    actorNickname,
    message,
    readAt: read ? new Date(now - ago + MINUTE).toISOString() : null,
    createdAt: new Date(now - ago).toISOString(),
    // 서버는 AI_JOB 알림에만 AI 기능과 이동용 id 를 채운다(2.15). 시드의 AI 알림은 둘 다 직무 분석이다.
    ...aiFields(targetType === 'AI_JOB' ? 'BRIEFING' : null),
  }))
}

function rows() {
  store ??= build()
  return store
}

/** AI 작업이 끝났다고 처음 알려 줄 때 알림 하나를 더한다. */
export function noteMockJobFinished(job, view) {
  if (!['SUCCEEDED', 'FAILED'].includes(view.status) || notedJobs.has(job.id)) return
  if (job.cancelled) return // 중단한 작업은 알리지 않는다
  notedJobs.add(job.id)
  const ok = view.status === 'SUCCEEDED'
  const names = {
    BRIEFING: '직무 분석',
    EXPERIMENT: '실험 제안',
    RETRO: '회고 코칭',
    ASSISTANT: 'AI 도우미 답변',
  }
  const name = names[job.feature] ?? 'AI 작업'
  rows().unshift({
    id: nextId++,
    type: ok ? 'AI_JOB_SUCCEEDED' : 'AI_JOB_FAILED',
    targetType: 'AI_JOB',
    targetId: job.id,
    actorId: null,
    actorNickname: null,
    message: ok ? `${name} 결과가 준비됐어요` : `${name}을 만들지 못했어요. 다시 시도해 주세요`,
    readAt: null,
    createdAt: new Date().toISOString(),
    ...aiFields(job.feature ?? null, {
      snapshotId: job.snapshotId,
      jobRoleId: job.body?.jobRoleId,
      postingId: job.postingId ?? job.body?.postingId,
      experienceId: job.body?.experienceId,
      experimentId: job.experimentId,
    }),
  })
}

/** 화면이 AI 작업의 최종 결과를 받았다는 신호(POST /ai-jobs/{id}/seen). 그 작업의 안 읽은 알림을 읽음으로 바꾼다. */
export function markMockJobSeen(jobId) {
  const at = new Date().toISOString()
  for (const row of rows()) {
    if (row.targetType === 'AI_JOB' && row.targetId === jobId && row.readAt === null)
      row.readAt = at
  }
}

/** 팀 초대장(TEAM_INVITED 알림). 없으면 null. */
export function findMockInvitation(id) {
  const row = rows().find((n) => n.id === id && n.type === 'TEAM_INVITED')
  return row ? { teamId: row.targetId } : null
}

export function removeMockInvitation(id) {
  store = rows().filter((n) => n.id !== id)
}

function notFound() {
  return {
    status: 404,
    data: {
      code: 'NOTIFICATION_NOT_FOUND',
      message: '알림을 찾을 수 없어요.',
      fieldErrors: [],
      requestId: 'mock',
    },
  }
}

/**
 * 맞는 요청이 없으면 null. 맞으면 { status, data }.
 * @param {{ method: string, url: string, params?: Record<string, unknown>, loggedIn: boolean }} req
 */
export function handleNotificationRequest({ method, url, params = {}, loggedIn }) {
  if (!url.startsWith('/notifications')) return null
  if (!loggedIn) {
    return {
      status: 401,
      data: {
        code: 'UNAUTHORIZED',
        message: '로그인이 필요해요.',
        fieldErrors: [],
        requestId: 'mock',
      },
    }
  }
  const all = rows()

  if (method === 'get' && url === '/notifications/unread-count') {
    return { status: 200, data: { count: all.filter((n) => !n.readAt).length } }
  }

  if (method === 'get' && url === '/notifications') {
    const size = parsePageSize(params.size)
    const page = Number(params.page ?? 0)
    if (size === null || !Number.isInteger(page) || page < 0) {
      return {
        status: 400,
        data: {
          code: 'INVALID_PAGE',
          message: 'page 또는 size 가 범위를 벗어났어요.',
          fieldErrors: [],
          requestId: 'mock',
        },
      }
    }
    const list =
      params.unreadOnly === true || params.unreadOnly === 'true'
        ? all.filter((n) => !n.readAt)
        : all
    return {
      status: 200,
      data: {
        content: list.slice(page * size, page * size + size),
        page,
        size,
        totalElements: list.length,
      },
    }
  }

  if (method === 'patch' && url === '/notifications/read-all') {
    const unread = all.filter((n) => !n.readAt)
    const at = new Date().toISOString()
    unread.forEach((n) => {
      n.readAt = at
    })
    return { status: 200, data: { updatedCount: unread.length } }
  }

  const match = url.match(/^\/notifications\/(\d+)\/read$/)
  if (method === 'patch' && match) {
    const item = all.find((n) => n.id === Number(match[1]))
    if (!item) return notFound()
    item.readAt ??= new Date().toISOString()
    return { status: 200, data: item }
  }

  return null
}
