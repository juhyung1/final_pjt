// 경험 기록(F1301~F1304)과 역량 선택지의 mock 응답. adapter.js 가 불러 쓴다.
// 데이터는 메모리에만 있어서 새로고침하면 처음 상태로 돌아간다. 모두 가짜 값이다.
import { seoulToday } from '../challengeStreak'
import { validateExperience } from '../experiences'
import { parsePageSize } from './pageParams.js'

const competencies = [
  { id: 1, displayName: 'REST API 설계' },
  { id: 2, displayName: 'SQL 작성' },
  { id: 3, displayName: '요구사항 분석' },
  { id: 4, displayName: '화면 구현' },
  { id: 5, displayName: '테스트 설계' },
  { id: 6, displayName: '데이터 시각화' },
  { id: 7, displayName: '버전 관리' },
  { id: 8, displayName: '문서 작성' },
  { id: 9, displayName: '협업·의사소통' },
  { id: 10, displayName: '문제 해결' },
]

const roleCompetencyIds = {
  1: [1, 2, 7, 5, 10],
  2: [4, 1, 7, 9, 10],
  3: [2, 6, 3, 8, 10],
  4: [5, 3, 8, 9, 7],
}

const experiences = [
  {
    id: 5,
    doneDate: '2026-11-28',
    type: 'PROJECT',
    title: '경험 기록 목록 조회 API 설계',
    task: '팀 프로젝트에서 경험 기록 목록 조회 API를 설계하고 구현했어요. 날짜·종류·역량 필터와 페이지 처리를 넣고, 응답 형식을 팀원과 맞췄어요.',
    outputLink: 'https://example.com/jobslab/pull/52',
    revision: 1,
    competencies: [
      { competencyId: 1, level: 2 },
      { competencyId: 2, level: 1 },
    ],
  },
  {
    id: 4,
    doneDate: '2026-11-25',
    type: 'ASSIGNMENT',
    title: '쇼핑몰 주문 테이블 설계',
    task: '데이터베이스 수업 과제로 쇼핑몰 주문 테이블 6개를 설계하고, 조인 쿼리를 직접 작성해 실행 계획을 비교했어요.',
    outputLink: null,
    revision: 1,
    competencies: [{ competencyId: 2, level: 2 }],
  },
  {
    id: 3,
    doneDate: '2026-11-18',
    type: 'CLASS',
    title: '로그인·회원가입 화면 구현',
    task: '웹 서비스 수업에서 화면 와이어프레임을 보고 로그인·회원가입 화면을 구현했어요.\n입력 오류 문구와 모바일 화면 배치까지 확인했어요.',
    outputLink: 'https://example.com/jobslab/login-screen',
    revision: 2,
    competencies: [
      { competencyId: 4, level: 1 },
      { competencyId: 9, level: 2 },
    ],
  },
  {
    id: 2,
    doneDate: '2026-11-10',
    type: 'SELF',
    title: '월별 추이 차트 그리기',
    task: '공개 데이터를 내려받아 월별 추이를 차트로 그려 보았어요. 같은 데이터를 막대와 선으로 그려 보며 어떤 차트가 읽기 쉬운지 비교했어요.',
    outputLink: null,
    revision: 1,
    competencies: [
      { competencyId: 6, level: 2 },
      { competencyId: 10, level: 2 },
    ],
  },
  {
    id: 1,
    doneDate: '2026-10-30',
    type: 'PROJECT',
    title: '서비스 요구사항 기능 목록 정리',
    task: '팀 프로젝트 첫 주에 서비스 요구사항을 정리해 기능 목록 표로 만들고, 팀원 4명과 우선순위를 정했어요.',
    outputLink: null,
    revision: 1,
    competencies: [
      { competencyId: 3, level: 1 },
      { competencyId: 8, level: 2 },
    ],
  },
]

const checkins = [
  {
    id: 1,
    experienceId: 5,
    jobRoleId: 1,
    reason: 'VOLUNTEER',
    retryIntent: 5,
    immersion: 4,
    difficulty: '필터 조건을 합치는 쿼리가 어려웠어요.',
    doneDate: '2026-11-28',
    createdDate: '2026-11-28',
  },
  {
    id: 2,
    experienceId: 3,
    jobRoleId: null,
    reason: 'REQUIRED',
    retryIntent: 3,
    immersion: null,
    difficulty: null,
    doneDate: '2026-11-18',
    createdDate: '2026-11-18',
  },
  // 챌린지 mock(challenges.js)의 연속 기록·배지(JL13) 확인용: 여러 날에 걸친 체크아웃. 12-10 은 "오늘 이후 날짜"(인증 후보에서 빠지고 인증하면 409) 확인용이다.
  ...[
    [3, '2026-11-26'],
    [4, '2026-11-27'],
    [5, '2026-12-02'],
    [6, '2026-12-03'],
    [7, '2026-12-10'],
  ].map(([id, doneDate]) => ({
    id,
    experienceId: 5,
    jobRoleId: 1,
    reason: 'VOLUNTEER',
    retryIntent: 4,
    immersion: 3,
    difficulty: null,
    doneDate,
    createdDate: doneDate,
  })),
]

let nextId = 6
let nextCheckinId = 8

const nameOf = (id) => competencies.find((c) => c.id === id)?.displayName ?? ''

function toTags(tags) {
  return tags.map((t) => ({
    competencyId: t.competencyId,
    displayName: nameOf(t.competencyId),
    level: t.level,
  }))
}

function listItem(e) {
  const { id, doneDate, endDate, ongoing, type, title, task, outputLink, revision } = e
  // title 은 실제 서버에 아직 없는 칸이다. mock 만 저장·반환한다(서버가 무시해도 화면은 한 일 첫 줄로 대신 보인다).
  return {
    id,
    doneDate,
    endDate: endDate ?? null,
    ongoing: ongoing ?? false,
    type,
    title,
    task,
    outputLink,
    revision,
    competencies: toTags(e.competencies),
  }
}

function detail(e) {
  return { ...listItem(e), checkins: checkins.filter((c) => c.experienceId === e.id) }
}

/** 지금 기록에 태그로 붙은 역량 id 모음. 직무 기준선 mock 이 "내 기록 있음"을 가릴 때 쓴다. */
export function recordedCompetencyIds() {
  return new Set(experiences.flatMap((e) => e.competencies.map((t) => t.competencyId)))
}

function error(status, code, message, fieldErrors = []) {
  return { status, data: { code, message, fieldErrors, requestId: 'mock' } }
}

const notFound = () => error(404, 'EXPERIENCE_NOT_FOUND', '경험 기록을 찾을 수 없어요.')

function checkPayload(body) {
  const payload = {
    doneDate: body.doneDate,
    endDate: body.endDate || null,
    ongoing: body.ongoing === true,
    type: body.type,
    title: typeof body.title === 'string' ? body.title.trim() : '',
    task: body.task,
    outputLink: body.outputLink ?? null,
    competencies: Array.isArray(body.competencies) ? body.competencies : [],
  }
  const errors = validateExperience(payload)
  // 서버는 사전에 없는 역량 id 도 거절한다.
  if (payload.competencies.some((t) => !competencies.some((c) => c.id === t.competencyId))) {
    errors.push({ field: 'competencies', reason: '없는 역량이에요.' })
  }
  return { payload, errors }
}

const validationError = (errors) =>
  error(400, 'VALIDATION_ERROR', '입력한 내용을 확인해 주세요.', errors)

/**
 * 맞는 요청이 없으면 null. 맞으면 { status, data }.
 * @param {{ method: string, url: string, params?: object, body: object, loggedIn: boolean }} req
 */
export function handleExperienceRequest({ method, url, params = {}, body, loggedIn }) {
  const checkinMatch = url.match(/^\/checkins(?:\/(\d+))?$/)
  if (checkinMatch) {
    if (!loggedIn) return error(401, 'UNAUTHORIZED', '로그인이 필요해요.')
    const target = checkins.find((item) => item.id === Number(checkinMatch[1]))
    if (method === 'get' && !checkinMatch[1]) {
      const rows = checkins.filter(
        (item) =>
          (!params.experienceId || item.experienceId === Number(params.experienceId)) &&
          (!params.jobRoleId || item.jobRoleId === Number(params.jobRoleId)),
      )
      // 백엔드: sort=createdAt 이면 남긴 날 최신순, 아니면 체크아웃 날짜 최신순(같은 날이면 id 내림차순)
      const key = params.sort === 'createdAt' ? 'createdDate' : 'doneDate'
      rows.sort((a, b) => String(b[key]).localeCompare(String(a[key])) || b.id - a.id)
      const page = Number(params.page) || 0
      const size = Number(params.size) || 20
      return {
        status: 200,
        data: {
          content: rows.slice(page * size, (page + 1) * size),
          page,
          size,
          totalElements: rows.length,
        },
      }
    }
    if (checkinMatch[1] && !target)
      return error(404, 'CHECKIN_NOT_FOUND', '체크아웃을 찾을 수 없어요.')
    if (method === 'get') return { status: 200, data: target }
    if (method === 'delete') {
      checkins.splice(checkins.indexOf(target), 1)
      return { status: 204, data: null }
    }
    if (method === 'post' || method === 'patch') {
      const experience = experiences.find((item) => item.id === body.experienceId)
      if (!experience) return notFound()
      if (
        !['VOLUNTEER', 'ASSIGNED', 'REQUIRED', 'OTHER'].includes(body.reason) ||
        [body.immersion, body.retryIntent].some(
          (n) => n != null && (!Number.isInteger(n) || n < 1 || n > 5),
        ) ||
        (body.difficulty?.length ?? 0) > 255 ||
        (target && target.experienceId !== body.experienceId)
      ) {
        return validationError([])
      }
      if (target) {
        Object.assign(target, body)
        return { status: 200, data: target }
      }
      const created = { id: nextCheckinId++, ...body, createdDate: seoulToday() }
      checkins.push(created)
      return { status: 201, data: created }
    }
    return null
  }
  // 지우기 전 안내(WT-07): mock 챌린지는 경험과 이어져 있지 않아 사라질 인증이 없다.
  const impactMatch = url.match(/^\/(experiences|checkins)\/(\d+)\/deletion-impact$/)
  if (impactMatch && method === 'get') {
    if (!loggedIn) return error(401, 'UNAUTHORIZED', '로그인이 필요해요.')
    const list = impactMatch[1] === 'experiences' ? experiences : checkins
    if (!list.some((item) => item.id === Number(impactMatch[2]))) {
      return impactMatch[1] === 'experiences'
        ? notFound()
        : error(404, 'CHECKIN_NOT_FOUND', '체크아웃을 찾을 수 없어요.')
    }
    return { status: 200, data: { challengeCertificationCount: 0, challengeCount: 0 } }
  }
  const isExperience = /^\/experiences(\/\d+)?$/.test(url)
  if (!isExperience && url !== '/competencies') return null
  if (!loggedIn) return error(401, 'UNAUTHORIZED', '로그인이 필요해요.')

  if (method === 'get' && url === '/competencies') {
    const keyword = String(params.keyword ?? '')
      .trim()
      .toLowerCase()
    return {
      status: 200,
      data: competencies.filter(
        (c) =>
          c.displayName.toLowerCase().includes(keyword) &&
          (!params.jobRoleId || (roleCompetencyIds[params.jobRoleId] ?? []).includes(c.id)),
      ),
    }
  }

  const idMatch = url.match(/^\/experiences\/(\d+)$/)
  const target = idMatch ? experiences.find((e) => e.id === Number(idMatch[1])) : null

  if (method === 'get' && url === '/experiences') {
    const page = Math.max(0, Number(params.page) || 0)
    // 백엔드(ExperienceService)는 size 가 1~50 이 아니면 400 INVALID_PAGE 를 준다.
    const size = parsePageSize(params.size)
    if (size === null) return error(400, 'INVALID_PAGE', 'size 는 1~50 사이여야 해요.')
    const keyword = String(params.keyword ?? '')
      .trim()
      .toLowerCase()
    if (keyword.length > 50) return error(400, 'INVALID_KEYWORD', '검색어는 50자 이하로 주세요.')
    const roleIds = roleCompetencyIds[params.jobRoleId] ?? []
    const rows = experiences
      .filter((e) => !params.from || e.doneDate >= params.from)
      .filter((e) => !params.to || e.doneDate <= params.to)
      .filter((e) => !params.type || e.type === params.type)
      .filter(
        (e) =>
          !params.competencyId ||
          e.competencies.some((t) => t.competencyId === Number(params.competencyId)),
      )
      .filter(
        (e) => !params.jobRoleId || e.competencies.some((t) => roleIds.includes(t.competencyId)),
      )
      .filter((e) =>
        [e.title, e.task, ...e.competencies.map((t) => nameOf(t.competencyId))].some((text) =>
          (text ?? '').toLowerCase().includes(keyword),
        ),
      )
      .sort((a, b) => b.doneDate.localeCompare(a.doneDate) || b.id - a.id)
    return {
      status: 200,
      data: {
        content: rows.slice(page * size, page * size + size).map(listItem),
        page,
        size,
        totalElements: rows.length,
      },
    }
  }

  if (method === 'post' && url === '/experiences') {
    const { payload, errors } = checkPayload(body)
    if (errors.length) return validationError(errors)
    const created = {
      id: nextId++,
      ...payload,
      task: payload.task.trim(),
      revision: 1,
      competencies: payload.competencies.map((t) => ({ ...t })),
    }
    experiences.push(created)
    return { status: 201, data: { id: created.id } }
  }

  if (idMatch && method === 'get')
    return target ? { status: 200, data: detail(target) } : notFound()

  if (idMatch && method === 'patch') {
    if (!target) return notFound()
    const { payload, errors } = checkPayload(body)
    if (errors.length) return validationError(errors)
    Object.assign(target, {
      ...payload,
      task: payload.task.trim(),
      revision: target.revision + 1,
      competencies: payload.competencies.map((t) => ({ ...t })),
    })
    return { status: 200, data: detail(target) }
  }

  if (idMatch && method === 'delete') {
    if (!target) return notFound()
    experiences.splice(experiences.indexOf(target), 1)
    for (let i = checkins.length - 1; i >= 0; i--) {
      if (checkins[i].experienceId === target.id) checkins.splice(i, 1)
    }
    return { status: 204, data: null }
  }

  return null
}

/**
 * 분석 mock(analyses.js)이 근거 기록을 읽을 때 쓴다. 안쪽 배열을 그대로 돌려주므로 읽기만 한다.
 * 경험을 고치거나 지우면 분석이 오래됨·무효로 바뀌는 흐름을 보여 주려고 둔다.
 */
export function peekExperienceData() {
  return { experiences, checkins, competencies }
}
