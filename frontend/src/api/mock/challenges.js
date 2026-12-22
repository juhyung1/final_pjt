// 챌린지(F1312·F1313)의 mock 응답: 목록·상세, 참여·취소, 인증·인증 취소. adapter.js 가 불러 쓴다. 모두 가짜 값이다.
// 응답 모양과 오류 코드는 백엔드 ChallengeDtos·ChallengeService 를 따른다.
// 인증할 활동은 경험 mock(체크아웃)과 실험 mock(완료한 실험)의 실제 데이터를 읽어서 확인한다.
// 챌린지 날짜는 mock 활동 날짜(2026-11 말)에 맞춘 고정값이라 시간이 지나면 기간 상태가 달라진다. 상태(period)는 오늘 날짜로 계산한다.
// 기간 필터를 볼 수 있게 진행 중(1)·마감(2·3·5~13)·예정(4)을 둔다. 1은 2027-01-31, 4는 2027-02-01 이 지나면 날짜를 다시 뒤로 민다.
// 운영자 등록·삭제(POST·DELETE /challenges)는 이미지 없이 제목·기간·목표만 받아 목록에 더한다(multipart 본문은 FormData 로 읽는다).
import { peekExperienceData } from './experiences'
import { listMockExperiments } from './experiments'

// 이미지 대신 쓰는 가짜 그림(SVG). 실제 응답의 imageUrl 은 /api/challenges/images/... 주소다.
const fakeImage = (label, color) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360" fill="${color}"/><text x="320" y="190" font-size="32" text-anchor="middle" fill="#ffffff">${label}</text></svg>`,
  )}`

const ROLE_NAMES_BY_ID = { 1: '백엔드 개발자', 2: '프론트엔드 개발자', 3: '데이터 분석가', 4: 'QA 엔지니어' }

const challenges = [
  {
    id: 1,
    title: '백엔드 기록 3번 채우기 (테스트용)',
    description: '테스트용 가짜 챌린지예요.\n기간 안에 체크아웃이나 완료한 실험 3번을 인증해 보세요.',
    jobRoleId: 1,
    jobRoleName: '백엔드 개발자',
    imageUrl: fakeImage('테스트 이미지', '#3151c4'),
    startDate: '2026-11-25',
    endDate: '2027-01-31',
    targetCount: 3,
  },
  {
    id: 2,
    title: '프론트엔드 화면 하나 만들기 (테스트용, 이미지 없음)',
    description: '테스트용 가짜 챌린지예요. 이미지가 없을 때 자리 표시가 나오는지 확인해요.',
    jobRoleId: 2,
    jobRoleName: '프론트엔드 개발자',
    imageUrl: null,
    startDate: '2026-11-30',
    endDate: '2026-12-14',
    targetCount: 5,
  },
  {
    id: 3,
    title: '11월 데이터 읽기 챌린지 (테스트용, 끝남)',
    description: '테스트용 가짜 챌린지예요. 기간이 끝나 참여할 수 없어요.',
    jobRoleId: 3,
    jobRoleName: '데이터 분석가',
    imageUrl: fakeImage('테스트 이미지', '#6b7380'),
    startDate: '2026-11-01',
    endDate: '2026-11-20',
    targetCount: 4,
  },
  {
    id: 4,
    title: '2월 QA 케이스 쓰기 (테스트용, 예정)',
    description: '테스트용 가짜 챌린지예요. 시작 전에는 참여만 하고 인증은 못 해요.',
    jobRoleId: 4,
    jobRoleName: 'QA 엔지니어',
    imageUrl: fakeImage('테스트 이미지', '#8a5a00'),
    startDate: '2027-02-01',
    endDate: '2027-02-28',
    targetCount: 2,
  },
  // 쪽 나누기(12개씩)를 볼 수 있게 마감된 챌린지 9개를 더해 모두 13개로 둔다.
  ...Array.from({ length: 9 }, (_, i) => ({
    id: 5 + i,
    title: `마감된 챌린지 ${i + 1} (테스트용)`,
    description: '테스트용 가짜 챌린지예요. 목록의 쪽 나누기를 확인해요.',
    jobRoleId: 1,
    jobRoleName: '백엔드 개발자',
    imageUrl: null,
    startDate: '2026-10-01',
    endDate: `2026-10-${20 - i}`,
    targetCount: 3,
  })),
]

// 내 참여(한 명분). 취소해도 행과 인증을 남겨 두고, 다시 참여하면 되살린다(백엔드와 같다).
const participations = new Map([
  [
    1,
    {
      status: 'JOINED',
      joinedAt: '2026-11-26T09:00:00',
      // 연속 기록·배지(JL13) 확인용으로 여러 날에 걸쳐 둔다: 11/26~11/28 연속 3일, 11/30(실험), 12/02.
      // 12/03 체크아웃(id 6)과 12/10 체크아웃(id 7)은 인증하지 않은 후보다. 12/03 은 인증하면 연속이 이어지고,
      // 12/10 은 오늘 이후라 후보 목록에서 빠지고 인증을 시도하면 409 ACTIVITY_IN_FUTURE 가 나온다.
      certifications: [
        { id: 1, activityType: 'CHECKIN', activityId: 1, createdAt: '2026-11-28T20:00:00' },
        { id: 2, activityType: 'CHECKIN', activityId: 3, createdAt: '2026-11-26T20:00:00' },
        { id: 3, activityType: 'CHECKIN', activityId: 4, createdAt: '2026-11-27T20:00:00' },
        { id: 4, activityType: 'EXPERIMENT', activityId: 3, createdAt: '2026-11-30T21:10:00' },
        { id: 5, activityType: 'CHECKIN', activityId: 5, createdAt: '2026-12-02T20:00:00' },
      ],
    },
  ],
])
let nextCertificationId = 6

const error = (status, code, message) => ({
  status,
  data: { code, message, fieldErrors: [], requestId: 'mock' },
})
const notFound = () => error(404, 'CHALLENGE_NOT_FOUND', '챌린지를 찾을 수 없어요.')

// 서버는 Asia/Seoul 날짜로 기간 상태를 계산한다.
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })

function periodOf(c) {
  const now = today()
  if (now < c.startDate) return 'UPCOMING'
  return now > c.endDate ? 'ENDED' : 'ONGOING'
}

const PERIOD_ORDER = { ONGOING: 0, UPCOMING: 1, ENDED: 2 }

// 인증할 내 활동. 체크아웃은 체크아웃 날짜, 실험은 회고 저장일을 날짜로 쓴다.
function findActivity(type, activityId) {
  if (type === 'CHECKIN') {
    const { checkins, experiences } = peekExperienceData()
    const checkin = checkins.find((c) => c.id === activityId)
    if (!checkin) return null
    const experience = experiences.find((e) => e.id === checkin.experienceId)
    return { label: experience?.task ?? '', date: checkin.createdDate ?? checkin.doneDate, status: null }
  }
  const experiment = listMockExperiments().find((e) => e.id === activityId)
  if (!experiment) return null
  return {
    label: experiment.task,
    date: experiment.retrospective?.createdAt?.slice(0, 10) ?? null,
    status: experiment.status,
  }
}

// 읽을 때마다 활동이 남아 있고 기간 안이며(실험은 완료) 인 인증만 센다(백엔드 validCertification 과 같다).
function validCertifications(c, participation) {
  return participation.certifications
    .map((cert) => ({ cert, activity: findActivity(cert.activityType, cert.activityId) }))
    .filter(({ cert, activity }) => {
      if (!activity?.date || activity.date < c.startDate || activity.date > c.endDate) return false
      // 서버는 날짜가 오늘 이후인 활동을 달성 수·인증 내역에서 뺀다(그날이 되면 다시 센다).
      if (activity.date > today()) return false
      return cert.activityType !== 'EXPERIMENT' || activity.status === 'COMPLETED'
    })
}

function progressOf(c, participation) {
  const achieved = validCertifications(c, participation).length
  const rate = c.targetCount <= 0 ? 0 : Math.min(100, Math.floor((achieved * 100) / c.targetCount))
  return { achieved, targetCount: c.targetCount, rate }
}

const joinedParticipation = (c) => {
  const p = participations.get(c.id)
  return p?.status === 'JOINED' ? p : null
}

function summary(c) {
  const p = joinedParticipation(c)
  return {
    id: c.id,
    title: c.title,
    jobRoleId: c.jobRoleId,
    jobRoleName: c.jobRoleName,
    imageUrl: c.imageUrl,
    startDate: c.startDate,
    endDate: c.endDate,
    targetCount: c.targetCount,
    period: periodOf(c),
    joined: p !== null,
    achieved: p ? progressOf(c, p).achieved : 0,
  }
}

function detail(c) {
  const p = joinedParticipation(c)
  return {
    id: c.id,
    title: c.title,
    description: c.description,
    jobRoleId: c.jobRoleId,
    jobRoleName: c.jobRoleName,
    imageUrl: c.imageUrl,
    startDate: c.startDate,
    endDate: c.endDate,
    targetCount: c.targetCount,
    period: periodOf(c),
    participation: p
      ? {
          joinedAt: p.joinedAt,
          progress: progressOf(c, p),
          certifications: validCertifications(c, p)
            .map(({ cert, activity }) => ({
              id: cert.id,
              activityType: cert.activityType,
              activityId: cert.activityId,
              label: activity.label,
              activityDate: activity.date,
              createdAt: cert.createdAt,
            }))
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id),
        }
      : null,
  }
}

// 진행 중(끝나는 날 가까운 순) → 시작 전(시작 가까운 순) → 끝남(최근에 끝난 순)
function sorted() {
  const key = (c) => {
    const period = periodOf(c)
    if (period === 'ONGOING') return c.endDate
    if (period === 'UPCOMING') return c.startDate
    return null
  }
  return [...challenges].sort((a, b) => {
    const byPeriod = PERIOD_ORDER[periodOf(a)] - PERIOD_ORDER[periodOf(b)]
    if (byPeriod !== 0) return byPeriod
    if (periodOf(a) === 'ENDED') return b.endDate.localeCompare(a.endDate)
    return key(a).localeCompare(key(b))
  })
}

const ACTIVITY_TYPES = ['CHECKIN', 'EXPERIMENT']

// AI 가 그린 배너 대신 쓰는 간단한 그림. 브라우저 canvas 로 블록 몇 개를 그려 JPEG Blob 으로 만든다.
function mockImageDraft() {
  const canvas = document.createElement('canvas')
  canvas.width = 480
  canvas.height = 320
  const context = canvas.getContext('2d')
  const blocks = [
    ['#e8f1ff', 0, 0, 480, 320],
    ['#3f6fd9', 110, 130, 80, 90],
    ['#7fa3ee', 200, 100, 80, 120],
    ['#f5c542', 290, 150, 80, 70],
  ]
  for (const [color, x, y, width, height] of blocks) {
    context.fillStyle = color
    context.fillRect(x, y, width, height)
  }
  const base64 = canvas.toDataURL('image/jpeg', 0.85).split(',')[1]
  const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))
  return new Blob([bytes], { type: 'image/jpeg' })
}

/**
 * 맞는 요청이 없으면 null. 맞으면 { status, data }. delayMs 가 있으면 adapter 가 그만큼 늦게 답한다.
 * @param {{ method: string, url: string, params?: object, body: object, loggedIn: boolean }} req
 */
export function handleChallengeRequest({ method, url, params = {}, body, loggedIn }) {
  if (method === 'post' && url === '/challenges/image-drafts') {
    if (!loggedIn) return error(401, 'UNAUTHORIZED', '로그인이 필요해요.')
    // 실제로는 10초 넘게 걸린다. 진행 표시가 보이도록 잠시 늦게 답한다.
    return { status: 200, data: mockImageDraft(), delayMs: 700 }
  }

  const match = url.match(/^\/challenges(?:\/(\d+)(?:\/(participation|certifications))?)?$/)
  if (!match) return null
  if (!loggedIn) return error(401, 'UNAUTHORIZED', '로그인이 필요해요.')
  const [, idText, part] = match

  if (!idText) {
    if (method === 'post' && typeof body?.get === 'function') {
      // 운영자 등록(multipart). 이미지는 저장하지 않고 없는 것으로 둔다.
      const roleId = Number(body.get('jobRoleId'))
      const created = {
        id: Math.max(0, ...challenges.map((item) => item.id)) + 1,
        title: String(body.get('title') ?? ''),
        description: String(body.get('description') ?? ''),
        jobRoleId: roleId,
        jobRoleName: ROLE_NAMES_BY_ID[roleId] ?? '',
        imageUrl: null,
        startDate: String(body.get('startDate') ?? ''),
        endDate: String(body.get('endDate') ?? ''),
        targetCount: Number(body.get('targetCount')),
      }
      challenges.push(created)
      return { status: 201, data: detail(created) }
    }
    return method === 'get' ? { status: 200, data: sorted().map(summary) } : null
  }

  const c = challenges.find((item) => item.id === Number(idText))

  if (!part) {
    if (method === 'delete') {
      if (!c) return notFound()
      challenges.splice(challenges.indexOf(c), 1)
      return { status: 204, data: null }
    }
    if (method !== 'get') return null
    return c ? { status: 200, data: detail(c) } : notFound()
  }
  if (!c) return notFound()

  if (part === 'participation') {
    const current = participations.get(c.id)
    if (method === 'post') {
      if (periodOf(c) === 'ENDED') {
        return error(409, 'CHALLENGE_ENDED', '끝난 챌린지에는 참여할 수 없어요.')
      }
      if (current?.status === 'JOINED') {
        return error(409, 'ALREADY_JOINED', '이미 참여 중인 챌린지예요.')
      }
      if (current) {
        current.status = 'JOINED'
      } else {
        participations.set(c.id, {
          status: 'JOINED',
          joinedAt: new Date().toISOString().slice(0, 19),
          certifications: [],
        })
      }
      return { status: 201, data: detail(c) }
    }
    if (method === 'delete') {
      if (current?.status !== 'JOINED') {
        return error(404, 'NOT_JOINED', '참여 중인 챌린지가 아니에요.')
      }
      current.status = 'CANCELED'
      return { status: 204, data: null }
    }
    return null
  }

  // certifications: 인증·취소는 참여 중이고 진행 중일 때만(백엔드 requireJoinedAndOngoing)
  const type = String(method === 'post' ? (body.activityType ?? '') : (params.activityType ?? ''))
    .trim()
    .toUpperCase()
  if (!['post', 'delete'].includes(method)) return null
  if (!ACTIVITY_TYPES.includes(type)) {
    return error(
      400,
      'INVALID_ACTIVITY_TYPE',
      'activityType 은 CHECKIN·EXPERIMENT 중 하나로 주세요.',
    )
  }
  const participation = joinedParticipation(c)
  if (!participation) return error(409, 'NOT_JOINED', '챌린지에 참여한 뒤 인증할 수 있어요.')
  if (periodOf(c) !== 'ONGOING') {
    return error(
      409,
      'CHALLENGE_NOT_ONGOING',
      '진행 중인 챌린지에서만 인증하거나 취소할 수 있어요.',
    )
  }
  const activityId = Number(method === 'post' ? body.activityId : params.activityId)

  if (method === 'delete') {
    const index = participation.certifications.findIndex(
      (cert) => cert.activityType === type && cert.activityId === activityId,
    )
    if (index < 0) return error(404, 'CERTIFICATION_NOT_FOUND', '인증 내역을 찾을 수 없어요.')
    participation.certifications.splice(index, 1)
    return { status: 204, data: null }
  }

  const activity = findActivity(type, activityId)
  if (!activity) return error(404, 'ACTIVITY_NOT_FOUND', '인증할 활동을 찾을 수 없어요.')
  if (type === 'EXPERIMENT' && (activity.status !== 'COMPLETED' || !activity.date)) {
    return error(409, 'EXPERIMENT_NOT_COMPLETED', '회고까지 마친(완료한) 실험만 인증할 수 있어요.')
  }
  if (activity.date < c.startDate || activity.date > c.endDate) {
    return error(409, 'ACTIVITY_OUT_OF_PERIOD', '챌린지 기간 안에 한 활동만 인증할 수 있어요.')
  }
  // 서버는 오늘(Asia/Seoul) 이후 날짜의 활동 인증을 막는다(체크아웃은 미래 날짜도 저장된다).
  if (activity.date > today()) {
    return error(
      409,
      'ACTIVITY_IN_FUTURE',
      '오늘 이후 날짜의 활동은 그날이 된 뒤에 인증할 수 있어요.',
    )
  }
  if (
    participation.certifications.some(
      (cert) => cert.activityType === type && cert.activityId === activityId,
    )
  ) {
    return error(409, 'ALREADY_CERTIFIED', '이미 인증한 활동이에요.')
  }
  participation.certifications.push({
    id: nextCertificationId++,
    activityType: type,
    activityId,
    createdAt: new Date().toISOString().slice(0, 19),
  })
  return { status: 201, data: progressOf(c, participation) }
}
