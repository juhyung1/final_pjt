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

export function handleAdminRequest({ method, url, params = {}, body, isAdmin, loggedIn }) {
  if (!url.startsWith('/admin/')) return null
  if (!loggedIn) return error(401, 'UNAUTHORIZED', '로그인이 필요해요.')
  if (!isAdmin) return error(403, 'FORBIDDEN', '운영자만 볼 수 있어요.')

  if (url === '/admin/postings') {
    if (method === 'get') return { status: 200, data: page(postings.map(postingItem), params) }
    if (method === 'post') {
      const p = {
        ...body,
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
      postings[index] = {
        ...postings[index],
        ...body,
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
