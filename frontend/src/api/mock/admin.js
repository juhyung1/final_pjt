// 운영자 화면(A-01 공고 관리·A-02 추출 검수·A-04 회원 권한)의 mock 응답. adapter.js 가 불러 쓴다. 모두 가짜 값이다.
// 응답 모양은 백엔드 AdminPostingController·AdminRequirementController·AdminUserDtos 를 따른다. 운영자(ADMIN)만 쓸 수 있다.
// 데이터는 메모리에만 있어서 새로고침하면 처음 상태로 돌아간다. 챌린지 등록·삭제는 mock/challenges.js 에 있다.

const error = (status, code, message) => ({
  status,
  data: { code, message, fieldErrors: [], requestId: 'mock' },
})

const ROLE_NAMES = { 1: '백엔드 개발자', 2: '프론트엔드 개발자', 3: '데이터 분석가', 4: 'QA 엔지니어' }

let nextPostingId = 5
const postings = [
  ['백엔드 신입 개발자', '(주)모노랩', 1, '2026-12-21', 'TUNE', 'SUCCEEDED'],
  ['서버 개발 인턴', '파인워크', 1, '2027-01-08', 'EVAL', 'RUNNING'],
  ['QA 엔지니어', '브릿지소프트', 4, '2026-12-24', 'TUNE', 'FAILED'],
  ['데이터 분석 주니어', '데이터웍스', 3, '2026-12-30', 'EVAL', 'PENDING'],
].map(([title, company, jobRoleId, expiresAt, evalSplit, extractStatus], i) => ({
  id: i + 1,
  title,
  company,
  jobRoleId,
  jobRoleName: ROLE_NAMES[jobRoleId],
  careerCondition: 'NEWCOMER',
  sourceUrl: 'https://example.com/jobs/' + (i + 1),
  body: '테스트용 가짜 공고 본문이에요.',
  publishedAt: '2026-12-01',
  expiresAt,
  evalSplit,
  extractStatus,
}))

const postingItem = (p) => ({
  id: p.id,
  title: p.title,
  company: p.company,
  jobRoleId: p.jobRoleId,
  jobRoleName: p.jobRoleName,
  expiresAt: p.expiresAt,
  evalSplit: p.evalSplit,
  extractStatus: p.extractStatus,
})

// 서버 AdminPostingService.validate 와 같은 필수 칸 규칙: 본문·원문 링크 필수, 마감일은 상시 채용(alwaysOpen)이 아니면 필수, 게시일은 선택.
function postingFieldErrors(posting, alwaysOpen) {
  const errors = []
  const add = (field, reason) => errors.push({ field, reason })
  if (!String(posting.title ?? '').trim()) add('title', '제목을 입력해 주세요.')
  if (!String(posting.company ?? '').trim()) add('company', '회사를 입력해 주세요.')
  if (!posting.jobRoleId) add('jobRoleId', '직무를 골라 주세요.')
  if (!String(posting.body ?? '').trim()) add('body', '본문을 입력해 주세요.')
  const url = String(posting.sourceUrl ?? '').trim()
  if (!url) add('sourceUrl', '원문 링크를 입력해 주세요.')
  else if (!/^https?:\/\/[^\s/]+/i.test(url)) add('sourceUrl', '올바른 공고 원문 URL을 입력해 주세요.')
  if (!posting.expiresAt && !alwaysOpen) add('expiresAt', '마감일을 입력하거나 상시 채용을 선택해 주세요.')
  else if (posting.publishedAt && posting.expiresAt && posting.expiresAt < posting.publishedAt)
    add('expiresAt', '마감일은 게시일보다 빠를 수 없어요.')
  return errors.length
    ? {
        status: 400,
        data: { code: 'INVALID_POSTING', message: '표시된 칸을 확인해 주세요.', fieldErrors: errors, requestId: 'mock' },
      }
    : null
}

// 요청 본문을 저장 모양으로: alwaysOpen 은 저장하지 않고(expiresAt null 이 상시 채용), 상시 채용이면 마감일을 비운다.
function postingFromBody(base, body) {
  const { alwaysOpen, ...rest } = body
  const merged = { ...base, ...rest }
  const open = alwaysOpen === true
  if (open && rest.expiresAt) return { conflict: true }
  if (open) merged.expiresAt = null
  return { merged, open: open || (alwaysOpen === undefined && base.expiresAt == null && !('expiresAt' in rest)) }
}

const EXTRACT_MATCH = {
  NONE: (p) => !p.extractStatus && p.evalSplit !== 'EVAL',
  RUNNING: (p) => ['PENDING', 'RUNNING'].includes(p.extractStatus),
  FAILED: (p) => p.extractStatus === 'FAILED',
  SUCCEEDED: (p) => p.extractStatus === 'SUCCEEDED',
}

// 서버 AdminPostingController.list 와 같은 선택 조건: keyword(제목·회사 부분 일치), jobRoleId, deadlineStatus(OPEN·CLOSED·ALWAYS), extractStatus(NONE·RUNNING·FAILED·SUCCEEDED). 없으면 전체.
function filterPostings(params) {
  const keyword = String(params.keyword ?? '').trim().toLowerCase()
  const status = params.deadlineStatus ?? ''
  if (status && !['OPEN', 'CLOSED', 'ALWAYS'].includes(status))
    return { error: error(400, 'INVALID_FILTER', '마감 상태를 확인해 주세요.') }
  const extract = params.extractStatus ?? ''
  if (extract && !EXTRACT_MATCH[extract])
    return { error: error(400, 'INVALID_FILTER', '추출 상태를 확인해 주세요.') }
  const today = new Date().toISOString().slice(0, 10)
  const items = postings.filter(
    (p) =>
      (!keyword || p.title.toLowerCase().includes(keyword) || p.company.toLowerCase().includes(keyword)) &&
      (!extract || EXTRACT_MATCH[extract](p)) &&
      (!params.jobRoleId || p.jobRoleId === Number(params.jobRoleId)) &&
      (!status ||
        (status === 'ALWAYS' && !p.expiresAt) ||
        (status === 'OPEN' && p.expiresAt && p.expiresAt >= today) ||
        (status === 'CLOSED' && p.expiresAt && p.expiresAt < today)),
  )
  return { items }
}

const requirements = [
  [1, '백엔드 신입 개발자', '(주)모노랩', 'RESTful API 설계 및 개발 경험이 있으신 분', 'REST API 설계', 'Spring', 'REQUIRED'],
  [1, '백엔드 신입 개발자', '(주)모노랩', 'Docker 기반 배포 경험이 있으면 좋아요', '컨테이너 배포', 'Docker', 'PREFERRED'],
  [3, 'QA 엔지니어', '브릿지소프트', '테스트 케이스를 직접 설계해 본 경험', '테스트 설계', '', 'REQUIRED'],
].map(([postingId, postingTitle, company, quote, competencyName, skillName, requirementType], i) => ({
  id: i + 1,
  postingId,
  postingTitle,
  company,
  jobRoleName: postingId === 3 ? 'QA 엔지니어' : '백엔드 개발자',
  competencyId: i + 1,
  competencyName,
  skillId: skillName ? i + 1 : null,
  skillName,
  requirementType,
  quote,
  extractedBy: 'AI',
  reviewStatus: 'PENDING',
}))

const users = [
  [1, 'minji', '민지', 'USER'],
  [2, 'jihun', '지훈', 'MENTOR'],
  [3, 'seoyeon', '서연', 'USER'],
  [4, 'admin', '운영팀', 'ADMIN'],
  [5, 'google_a1b2c3d4e5f6g7h8', '하늘', 'USER'],
].map(([id, loginId, nickname, role]) => ({ id, loginId, nickname, role, createdAt: '2026-12-01T09:00:00' }))

const page = (items, params = {}) => {
  const size = Number(params.size) || 20
  const number = Number(params.page) || 0
  return {
    content: items.slice(number * size, number * size + size),
    page: number,
    size,
    totalElements: items.length,
  }
}

// AI 챗봇 스위치(mock): 서버처럼 기본 OFF, 키는 설정된 것으로 둔다.
const assistantSwitch = { enabled: false, keyConfigured: true }
const assistantSwitchResponse = () => ({
  ...assistantSwitch,
  active: assistantSwitch.enabled && assistantSwitch.keyConfigured,
})

/** 회원에게 챗봇이 열려 있는지(GET /assistant/config 와 ASSISTANT 접수 검사가 쓴다) */
export const isAssistantActive = () => assistantSwitchResponse().active

export function handleAdminRequest({ method, url, params = {}, body, isAdmin, loggedIn }) {
  if (!url.startsWith('/admin/')) return null
  if (!loggedIn) return error(401, 'UNAUTHORIZED', '로그인이 필요해요.')
  if (!isAdmin) return error(403, 'FORBIDDEN', '운영자만 볼 수 있어요.')

  if (url === '/admin/postings') {
    if (method === 'get') {
      const filtered = filterPostings(params)
      return filtered.error ?? { status: 200, data: page(filtered.items.map(postingItem), params) }
    }
    if (method === 'post') {
      const { merged, open, conflict } = postingFromBody({}, body)
      const invalid = conflict
        ? error(400, 'INVALID_POSTING', '상시 채용이면 마감일을 비워 주세요.')
        : postingFieldErrors(merged, open)
      if (invalid) return invalid
      const p = {
        ...merged,
        id: nextPostingId++,
        jobRoleName: ROLE_NAMES[body.jobRoleId] ?? '',
        extractStatus: null,
      }
      postings.unshift(p)
      return { status: 201, data: p }
    }
  }
  const postingMatch = url.match(/^\/admin\/postings\/(\d+)$/)
  if (postingMatch) {
    const index = postings.findIndex((p) => p.id === Number(postingMatch[1]))
    if (index < 0) return error(404, 'POSTING_NOT_FOUND', '공고를 찾을 수 없어요.')
    if (method === 'get') return { status: 200, data: postings[index] }
    if (method === 'patch') {
      const { merged, open, conflict } = postingFromBody(postings[index], body)
      const invalid = conflict
        ? error(400, 'INVALID_POSTING', '상시 채용이면 마감일을 비워 주세요.')
        : postingFieldErrors(merged, open)
      if (invalid) return invalid
      postings[index] = {
        ...merged,
        jobRoleName: ROLE_NAMES[body.jobRoleId] ?? postings[index].jobRoleName,
      }
      return { status: 200, data: postings[index] }
    }
    if (method === 'delete') {
      postings.splice(index, 1)
      return { status: 204, data: null }
    }
  }

  if (url === '/admin/requirements' && method === 'get') {
    const status = params.reviewStatus || 'PENDING'
    const items = requirements.filter(
      (r) =>
        r.reviewStatus === status && (!params.postingId || r.postingId === Number(params.postingId)),
    )
    return { status: 200, data: page(items, params) }
  }
  const reqMatch = url.match(/^\/admin\/requirements\/(\d+)$/)
  if (reqMatch && method === 'patch') {
    const item = requirements.find((r) => r.id === Number(reqMatch[1]))
    if (!item) return error(404, 'REQUIREMENT_NOT_FOUND', '검수 항목을 찾을 수 없어요.')
    item.reviewStatus = body.reviewStatus ?? item.reviewStatus
    if (body.requirementType) item.requirementType = body.requirementType
    return { status: 200, data: item }
  }

  if (url === '/admin/dashboard' && method === 'get') {
    const calls = [12, 30, 25, 0, 41, 38, 27]
    return {
      status: 200,
      data: {
        date: '2026-12-15',
        totalUsers: 128,
        newUsersToday: 3,
        activeUsersToday: 9,
        aiToday: { calls: 27, totalTokens: 48210, errors: 2, errorRate: 0.0741, avgLatencyMs: 1830 },
        dailyCalls: calls.map((n, i) => ({ date: `2026-12-${String(9 + i).padStart(2, '0')}`, calls: n })),
        todo: {
          pendingReviews: requirements.filter((r) => r.reviewStatus === 'PENDING').length,
          failedExtracts: postings.filter(EXTRACT_MATCH.FAILED).length,
          waitingExtracts: postings.filter(EXTRACT_MATCH.NONE).length,
          missingSummaries: 12,
        },
      },
    }
  }

  if (url === '/admin/settings/assistant') {
    if (method === 'put') {
      if (typeof body?.enabled !== 'boolean') {
        return error(400, 'INVALID_ENABLED', 'enabled 는 true 또는 false 로 주세요.')
      }
      assistantSwitch.enabled = body.enabled
    }
    return { status: 200, data: assistantSwitchResponse() }
  }

  if (url === '/admin/users' && method === 'get') {
    const keyword = String(params.keyword ?? '').trim()
    const items = users.filter((u) => !keyword || u.nickname.includes(keyword) || u.loginId.includes(keyword))
    return { status: 200, data: page(items, params) }
  }
  const roleMatch = url.match(/^\/admin\/users\/(\d+)\/role$/)
  if (roleMatch && method === 'patch') {
    const user = users.find((u) => u.id === Number(roleMatch[1]))
    if (!user) return error(404, 'USER_NOT_FOUND', '회원을 찾을 수 없어요.')
    if (user.role === 'ADMIN') return error(409, 'ADMIN_ROLE_LOCKED', '운영자 권한은 바꿀 수 없어요.')
    user.role = body.role
    return { status: 200, data: user }
  }
  return null
}
