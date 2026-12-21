// 멘토 신청(WT-07, API 명세 2.18)의 mock 응답: POST·GET /mentor-applications(/me), GET /admin/mentor-applications, POST .../{id}/approve·reject.
// 응답 모양은 백엔드 MentorApplicationDtos 와 같다. 값은 모두 가짜이고 새로고침하면 처음 상태로 돌아간다.
const error = (status, code, message) => ({
  status,
  data: { code, message, fieldErrors: [], requestId: 'mock' },
})

const LIMITS = { field: 30, career: 100, intro: 500 }
const MESSAGES = {
  field: '분야를 적어 주세요.',
  career: '경력을 한 줄로 적어 주세요.',
  intro: '소개를 적어 주세요.',
}

let nextId = 2
const applications = [
  {
    id: 1,
    userId: 21,
    loginId: 'dayun',
    nickname: '다윤',
    field: '프론트엔드',
    career: '스타트업 프론트엔드 2년',
    intro: '포트폴리오 첨삭과 면접 준비를 도와드릴 수 있어요.',
    status: 'PENDING',
    rejectReason: null,
    reviewedAt: null,
    createdAt: '2026-12-20T10:00:00',
  },
]

const strip = (application) => {
  const { userId: _userId, loginId: _loginId, nickname: _nickname, ...mine } = application
  return mine
}

export function handleMentorApplicationRequest({ method, url, params = {}, body, user }) {
  if (!url.startsWith('/mentor-applications') && !url.startsWith('/admin/mentor-applications'))
    return null
  if (!user) return error(401, 'UNAUTHORIZED', '로그인이 필요해요.')

  if (url === '/mentor-applications/me' && method === 'get') {
    const mine = applications.filter((a) => a.userId === user.id).at(-1)
    return mine ? { status: 200, data: strip(mine) } : { status: 204, data: '' }
  }
  if (url === '/mentor-applications' && method === 'post') {
    if (user.role !== 'USER')
      return error(
        409,
        'MENTOR_APPLICATION_NOT_ALLOWED',
        '이미 멘토이거나 운영자라서 신청할 수 없어요.',
      )
    for (const key of Object.keys(LIMITS)) {
      const value = String(body?.[key] ?? '').trim()
      if (!value || value.length > LIMITS[key])
        return error(400, 'VALIDATION_FAILED', MESSAGES[key])
    }
    if (applications.some((a) => a.userId === user.id && a.status === 'PENDING')) {
      return error(409, 'MENTOR_APPLICATION_PENDING', '검토 중인 멘토 신청이 있어요.')
    }
    const created = {
      id: nextId++,
      userId: user.id,
      loginId: user.loginId ?? 'me',
      nickname: user.nickname ?? '나',
      field: body.field.trim(),
      career: body.career.trim(),
      intro: body.intro.trim(),
      status: 'PENDING',
      rejectReason: null,
      reviewedAt: null,
      createdAt: new Date().toISOString().slice(0, 19),
    }
    applications.push(created)
    return { status: 201, data: strip(created) }
  }

  if (user.role !== 'ADMIN') return error(403, 'FORBIDDEN', '권한이 없어요.')
  if (url === '/admin/mentor-applications' && method === 'get') {
    const content = applications
      .filter((a) => !params.status || a.status === params.status)
      .reverse()
    return {
      status: 200,
      data: { content, page: 0, size: Number(params.size) || 20, totalElements: content.length },
    }
  }
  const match = url.match(/^\/admin\/mentor-applications\/(\d+)\/(approve|reject)$/)
  if (match && method === 'post') {
    const target = applications.find((a) => a.id === Number(match[1]))
    if (!target) return error(404, 'MENTOR_APPLICATION_NOT_FOUND', '멘토 신청을 찾을 수 없어요.')
    if (target.status !== 'PENDING')
      return error(409, 'MENTOR_APPLICATION_ALREADY_REVIEWED', '이미 처리된 신청이에요.')
    target.status = match[2] === 'approve' ? 'APPROVED' : 'REJECTED'
    target.rejectReason = match[2] === 'reject' ? String(body?.reason ?? '').trim() || null : null
    target.reviewedAt = new Date().toISOString().slice(0, 19)
    return { status: 204, data: '' }
  }
  return null
}
