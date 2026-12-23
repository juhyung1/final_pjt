// 게시판·댓글(F1314·F1315)의 mock 응답. adapter.js 가 불러 쓴다. 모두 가짜 값이다.
// 응답 모양·오류 코드는 백엔드 PostService·PostDtos 를 따른다:
// 익명 글은 author 가 null, 탈퇴 회원은 { id: null, nickname: '탈퇴한 사용자', withdrawn: true }, 남의 글 수정·삭제는 403 NOT_AUTHOR.
// 직무 이름은 직무 mock, 연결할 실험(내 COMPLETED 실험)은 실험 mock 의 실제 데이터를 읽는다.
import { listMockExperiments } from './experiments'
import { handleJobRoleRequest } from './jobRoles'
import { POST_SORTS, byPinThenSort } from './postOrder'

const BOARD_TYPES = ['REVIEW', 'MENTOR_QA', 'FREE', 'TEAM_RECRUIT']
const REPORT_REASONS = ['SPAM', 'ABUSE', 'SEXUAL', 'PRIVACY', 'OTHER']

// 작성자 (mock 로그인 사용자는 adapter 의 id 2 '테스트사용자', 운영자 id 1)
const users = {
  1: { id: 1, nickname: '테스트운영자', role: 'ADMIN', status: 'ACTIVE' },
  2: { id: 2, nickname: '테스트사용자', role: 'USER', status: 'ACTIVE' },
  7: { id: 7, nickname: '김멘토(테스트)', role: 'MENTOR', status: 'ACTIVE' },
  8: { id: 8, nickname: '탈퇴한 사용자', role: 'USER', status: 'WITHDRAWN' },
  9: { id: 9, nickname: '다른사용자(테스트)', role: 'USER', status: 'ACTIVE' },
}

const posts = [
  {
    id: 1,
    authorId: 9,
    boardType: 'REVIEW',
    jobRoleId: 1,
    experimentId: null,
    title: 'API 하나 만들어 본 실험 후기 (테스트용)',
    body: '테스트용 가짜 글이에요.\n작은 CRUD API 를 직접 만들어 보니 생각보다 재미있었어요.',
    anonymous: false,
    viewCount: 24,
    likes: [7, 8],
    createdAt: '2026-11-29T20:10:00',
    updatedAt: '2026-11-29T20:10:00',
  },
  {
    id: 2,
    authorId: 9,
    boardType: 'REVIEW',
    jobRoleId: 2,
    experimentId: null,
    title: '익명으로 남기는 화면 실험 후기 (테스트용)',
    body: '테스트용 가짜 익명 글이에요. 작성자 정보가 응답에 없어요.',
    anonymous: true,
    createdAt: '2026-11-30T09:00:00',
    updatedAt: '2026-11-30T09:00:00',
  },
  {
    id: 3,
    authorId: 2,
    boardType: 'MENTOR_QA',
    jobRoleId: null,
    experimentId: null,
    title: '신입 백엔드 포트폴리오에 꼭 들어가야 할 것? (테스트용)',
    body: '테스트용 가짜 질문이에요. 내가 쓴 글이라 수정·삭제 버튼이 보여요.',
    anonymous: false,
    createdAt: '2026-12-01T13:00:00',
    updatedAt: '2026-12-01T13:00:00',
  },
  {
    id: 4,
    authorId: 8,
    boardType: 'FREE',
    jobRoleId: null,
    experimentId: null,
    title: '탈퇴한 회원이 남긴 글 (테스트용)',
    body: '테스트용 가짜 글이에요. 작성자가 "탈퇴한 사용자"로 보이고 링크가 없어요.',
    anonymous: false,
    createdAt: '2026-12-01T18:00:00',
    updatedAt: '2026-12-01T18:00:00',
  },
]

const comments = [
  {
    id: 1,
    postId: 3,
    authorId: 7,
    body: '테스트용 멘토 답변이에요. 배포까지 해 본 경험이면 좋아요.',
    createdAt: '2026-12-01T14:00:00',
    updatedAt: '2026-12-01T14:00:00',
  },
  {
    id: 2,
    postId: 3,
    authorId: 8,
    body: '테스트용 탈퇴 회원 댓글이에요.',
    createdAt: '2026-12-01T15:00:00',
    updatedAt: '2026-12-01T15:00:00',
  },
  {
    id: 3,
    postId: 1,
    authorId: 2,
    body: '테스트용 내 댓글이에요. 수정·삭제할 수 있어요.',
    createdAt: '2026-11-30T10:00:00',
    updatedAt: '2026-11-30T10:00:00',
  },
]

let nextPostId = 5
let nextCommentId = 4

const error = (status, code, message) => ({
  status,
  data: { code, message, fieldErrors: [], requestId: 'mock' },
})
const ok = (status, data) => ({ status, data })
// 서버는 한국 시각을 시간대 표시 없이 준다(운영 MySQL·앱 TZ=Asia/Seoul). UTC 로 만들면 목록의 "방금 전"이 9시간 전이 된다.
const seoulTime = (ms) => new Date(ms + 9 * 3600000).toISOString().slice(0, 19)
const now = () => seoulTime(Date.now())

function jobRoleName(id) {
  if (id == null) return null
  return handleJobRoleRequest({ method: 'get', url: `/job-roles/${id}` })?.data?.name ?? null
}

function author(anonymous, authorId) {
  if (anonymous) return null
  const u = users[authorId]
  if (!u || u.status !== 'ACTIVE')
    return { id: null, nickname: '탈퇴한 사용자', mentor: false, withdrawn: true }
  return { id: u.id, nickname: u.nickname, mentor: u.role === 'MENTOR', withdrawn: false }
}

const commentCount = (postId) => comments.filter((c) => c.postId === postId && !c.deleted).length
// 답글(parentId)은 원댓글 바로 뒤에 온다(서버 PostMapper.findComments 와 같은 순서)
const rootOf = (c) => c.parentId ?? c.id

function item(p, userId = null) {
  return {
    id: p.id,
    boardType: p.boardType,
    jobRoleId: p.jobRoleId,
    jobRoleName: jobRoleName(p.jobRoleId),
    title: p.title,
    anonymous: p.anonymous,
    author: author(p.anonymous, p.authorId),
    commentCount: commentCount(p.id),
    createdAt: p.createdAt,
    viewCount: p.viewCount ?? 0,
    likeCount: (p.likes ?? []).length,
    likedByMe: userId != null && (p.likes ?? []).includes(userId),
    scrappedByMe: userId != null && (p.scraps ?? []).includes(userId),
    pinned: p.pinnedAt != null,
  }
}

// 상단 고정(서버 PostService.checkPin 과 같음): true 는 운영자만. 빼면 그대로, false 면 해제, 이미 고정이면 고정 시각을 지킨다.
const pinForbidden = (body, user) =>
  body.pinned === true && user?.role !== 'ADMIN'
    ? error(403, 'PIN_ADMIN_ONLY', '상단 고정은 운영자만 할 수 있어요.')
    : null
function applyPin(p, body) {
  if (body.pinned === true) p.pinnedAt = p.pinnedAt ?? now()
  else if (body.pinned === false) p.pinnedAt = null
}
function detail(p, userId) {
  return {
    ...item(p, userId),
    experimentId: p.experimentId,
    body: p.body,
    mine: userId === p.authorId,
    updatedAt: p.updatedAt,
    scrapCount: (p.scraps ?? []).length,
  }
}

function commentView(c, userId) {
  const base = {
    id: c.id,
    postId: c.postId,
    parentId: c.parentId ?? null,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  }
  // 답글이 남아 자리만 남은 삭제된 원댓글: 본문·작성자를 보내지 않는다(서버와 같음)
  if (c.deleted) return { ...base, author: null, body: '', mine: false, deleted: true }
  return {
    ...base,
    author: author(false, c.authorId),
    body: c.body,
    mine: userId === c.authorId,
    deleted: false,
    replyTo: c.replyToUserId ? author(false, c.replyToUserId).nickname : null,
  }
}

function page(rows, params, defaultSize) {
  const p = Number(params.page ?? 0)
  const size = Number(params.size ?? defaultSize)
  if (!(p >= 0) || !(size >= 1 && size <= 50))
    return error(400, 'INVALID_PAGE', 'page 는 0 이상, size 는 1~50 사이로 주세요.')
  return ok(200, {
    content: rows.slice(p * size, p * size + size),
    page: p,
    size,
    totalElements: rows.length,
  })
}

/** PostService.validate 와 같은 순서로 확인한다. 통과하면 저장할 값, 아니면 { error } */
function validate(body, userId) {
  if (!BOARD_TYPES.includes(body.boardType))
    return {
      error: error(
        400,
        'INVALID_BOARD_TYPE',
        'boardType 은 REVIEW·MENTOR_QA·FREE·TEAM_RECRUIT 중 하나로 주세요.',
      ),
    }
  if (!String(body.title ?? '').trim() || !String(body.body ?? '').trim()) {
    return {
      error: {
        status: 400,
        data: {
          code: 'VALIDATION_FAILED',
          message: '입력값을 확인해 주세요.',
          fieldErrors: [],
          requestId: 'mock',
        },
      },
    }
  }
  if (body.jobRoleId != null && !jobRoleName(body.jobRoleId))
    return { error: error(404, 'JOB_ROLE_NOT_FOUND', '직무를 찾을 수 없어요.') }
  if (body.experimentId != null) {
    // 실험 mock 은 로그인한 한 사람의 실험이다.
    const exp = listMockExperiments().find((e) => e.id === Number(body.experimentId))
    if (!exp || userId == null)
      return { error: error(404, 'EXPERIMENT_NOT_FOUND', '실험을 찾을 수 없어요.') }
    if (exp.status !== 'COMPLETED')
      return {
        error: error(
          409,
          'EXPERIMENT_NOT_COMPLETED',
          '회고를 마친 실험만 후기에 연결할 수 있어요.',
        ),
      }
  }
  return {
    value: {
      boardType: body.boardType,
      jobRoleId: body.jobRoleId ?? null,
      experimentId: body.experimentId ?? null,
      title: String(body.title).trim(),
      body: body.body,
      anonymous: body.boardType !== 'TEAM_RECRUIT' && body.anonymous === true,
    },
  }
}

// 커뮤니티 사이드바(12/21 QA): 서버 PostService.popular·activity 와 같은 규칙
const POPULAR_DAYS = 7
const ACTIVITY_TYPES = ['WRITTEN', 'LIKED', 'COMMENTED', 'SCRAPPED']
const likeCount = (p) => (p.likes ?? []).length
/** 최근 7일 안에 쓴 글 중 좋아요가 있는 글을 좋아요·조회수·최신순으로 3개 */
function popularRows(userId) {
  const since = seoulTime(Date.now() - POPULAR_DAYS * 86400000)
  return posts
    .filter((p) => p.createdAt >= since && likeCount(p) > 0)
    .sort(
      (a, b) =>
        likeCount(b) - likeCount(a) ||
        (b.viewCount ?? 0) - (a.viewCount ?? 0) ||
        b.createdAt.localeCompare(a.createdAt) ||
        b.id - a.id,
    )
    .slice(0, 3)
    .map((p) => item(p, userId))
}
/** 내 활동 종류별 글(최신 글순). 댓글 단 글은 글 하나로 센다 */
function activityRows(type, userId) {
  const matches = {
    WRITTEN: (p) => p.authorId === userId,
    LIKED: (p) => (p.likes ?? []).includes(userId),
    COMMENTED: (p) =>
      comments.some((c) => c.postId === p.id && c.authorId === userId && !c.deleted),
    SCRAPPED: (p) => (p.scraps ?? []).includes(userId),
  }[type]
  return posts.filter(matches).sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id)
}

const notAuthor = () => error(403, 'NOT_AUTHOR', '작성자만 고치거나 지울 수 있어요.')
const postNotFound = () => error(404, 'POST_NOT_FOUND', '게시글을 찾을 수 없어요.')

export function handlePostRequest({ method, url, params = {}, body = {}, user }) {
  const listMatch = url === '/posts'
  const postMatch = url.match(/^\/posts\/(\d+)$/)
  const commentsMatch = url.match(/^\/posts\/(\d+)\/comments$/)
  const commentMatch = url.match(/^\/comments\/(\d+)$/)
  const commentReportMatch = url.match(/^\/comments\/(\d+)\/report$/)
  const engageMatch = url.match(/^\/posts\/(\d+)\/(like|scrap|report)$/)
  const sidebarMatch = ['/posts/popular', '/users/me/posts', '/users/me/post-activity'].includes(
    url,
  )
  if (
    !listMatch &&
    !postMatch &&
    !commentsMatch &&
    !commentMatch &&
    !commentReportMatch &&
    !engageMatch &&
    !sidebarMatch
  )
    return null
  const userId = user?.id ?? null
  const needLogin = () => error(401, 'UNAUTHORIZED', '로그인이 필요해요.')

  if (url === '/posts/popular' && method === 'get') return ok(200, popularRows(userId))
  if (url === '/users/me/post-activity' && method === 'get') {
    if (!userId) return needLogin()
    const [written, liked, commented, scrapped] = ACTIVITY_TYPES.map(
      (type) => activityRows(type, userId).length,
    )
    return ok(200, { written, liked, commented, scrapped })
  }
  if (url === '/users/me/posts' && method === 'get') {
    if (!userId) return needLogin()
    if (!ACTIVITY_TYPES.includes(params.type))
      return error(
        400,
        'INVALID_ACTIVITY_TYPE',
        'type 은 WRITTEN·LIKED·COMMENTED·SCRAPPED 중 하나로 주세요.',
      )
    return page(
      activityRows(params.type, userId).map((p) => item(p, userId)),
      params,
      20,
    )
  }

  if (listMatch && method === 'get') {
    const boardType = params.boardType || null
    if (boardType && !BOARD_TYPES.includes(boardType))
      return error(
        400,
        'INVALID_BOARD_TYPE',
        'boardType 은 REVIEW·MENTOR_QA·FREE·TEAM_RECRUIT 중 하나로 주세요.',
      )
    const keyword = String(params.keyword ?? '')
      .trim()
      .toLowerCase()
    if (keyword.length > 50) return error(400, 'INVALID_KEYWORD', '검색어는 50자 이하로 주세요.')
    const searchIn = params.searchIn || 'title_body'
    if (!['title_body', 'title', 'body'].includes(searchIn))
      return error(400, 'INVALID_SEARCH_IN', 'searchIn 은 title_body·title·body 중 하나로 주세요.')
    const searchText = (p) => (searchIn === 'title_body' ? `${p.title}\n${p.body}` : p[searchIn])
    const sort = params.sort || 'latest'
    if (!POST_SORTS.includes(sort))
      return error(400, 'INVALID_SORT', 'sort 는 latest·views·likes 중 하나로 주세요.')
    const rows = posts
      .filter((p) => !boardType || p.boardType === boardType)
      .filter((p) => !params.jobRoleId || p.jobRoleId === Number(params.jobRoleId))
      .filter((p) => String(params.noJobRole) !== 'true' || p.jobRoleId == null)
      .filter((p) => !keyword || searchText(p).toLowerCase().includes(keyword))
      .sort(byPinThenSort(sort))
      .map((p) => item(p, userId))
    return page(rows, params, 20)
  }

  if (listMatch && method === 'post') {
    if (!userId) return needLogin()
    const pinError = pinForbidden(body, user)
    if (pinError) return pinError
    const checked = validate(body, userId)
    if (checked.error) return checked.error
    const p = {
      id: nextPostId++,
      authorId: userId,
      ...checked.value,
      createdAt: now(),
      updatedAt: now(),
    }
    applyPin(p, body)
    posts.push(p)
    return ok(201, detail(p, userId))
  }

  if (engageMatch && method === 'post') {
    if (!userId) return needLogin()
    const p = posts.find((x) => x.id === Number(engageMatch[1]))
    if (!p) return postNotFound()
    const kind = engageMatch[2]
    if (kind === 'report') {
      if (!REPORT_REASONS.includes(body.reason))
        return error(
          400,
          'INVALID_REPORT_REASON',
          '신고 사유는 SPAM·ABUSE·SEXUAL·PRIVACY·OTHER 중 하나로 주세요.',
        )
      if (p.authorId === userId)
        return error(403, 'CANNOT_REPORT_OWN_POST', '내 글은 신고할 수 없어요.')
      p.reports = p.reports ?? []
      if (p.reports.includes(userId)) return error(409, 'ALREADY_REPORTED', '이미 신고한 글이에요.')
      p.reports.push(userId)
      return ok(201, { reported: true })
    }
    const key = kind === 'like' ? 'likes' : 'scraps'
    const list = (p[key] = p[key] ?? [])
    const at = list.indexOf(userId)
    if (at >= 0) list.splice(at, 1)
    else list.push(userId)
    return ok(
      200,
      kind === 'like'
        ? { liked: at < 0, likeCount: list.length }
        : { scrapped: at < 0, scrapCount: list.length },
    )
  }

  if (postMatch) {
    const p = posts.find((x) => x.id === Number(postMatch[1]))
    if (method === 'get') {
      if (!p) return postNotFound()
      // 조회수 규칙(서버와 같음): 작성자 본인이 아니면 열 때마다 +1
      if (p.authorId !== userId) p.viewCount = (p.viewCount ?? 0) + 1
      return ok(200, detail(p, userId))
    }
    if (!userId) return needLogin()
    if (!p) return postNotFound()
    if (p.authorId !== userId) return notAuthor()
    if (method === 'patch') {
      const pinError = pinForbidden(body, user)
      if (pinError) return pinError
      const checked = validate(body, userId)
      if (checked.error) return checked.error
      Object.assign(p, checked.value, { updatedAt: now() })
      applyPin(p, body)
      return ok(200, detail(p, userId))
    }
    if (method === 'delete') {
      posts.splice(posts.indexOf(p), 1)
      for (let i = comments.length - 1; i >= 0; i--)
        if (comments[i].postId === p.id) comments.splice(i, 1)
      return ok(204, null)
    }
  }

  if (commentsMatch) {
    const postId = Number(commentsMatch[1])
    if (!posts.some((p) => p.id === postId)) return postNotFound()
    if (method === 'get') {
      const rows = comments
        .filter((c) => c.postId === postId)
        .sort((a, b) => rootOf(a) - rootOf(b) || a.id - b.id)
        .map((c) => commentView(c, userId))
      const res = page(rows, params, 50)
      res.data.visibleElements = commentCount(postId)
      return res
    }
    if (method === 'post') {
      if (!userId) return needLogin()
      if (!String(body.body ?? '').trim())
        return error(400, 'VALIDATION_FAILED', '댓글을 적어 주세요.')
      let parentId = null
      let replyToUserId = null
      if (body.parentId != null) {
        const parent = comments.find((x) => x.id === Number(body.parentId) && x.postId === postId)
        if (!parent) return error(404, 'COMMENT_NOT_FOUND', '댓글을 찾을 수 없어요.')
        if (parent.deleted)
          return error(409, 'COMMENT_DELETED', '삭제된 댓글에는 답글을 달 수 없어요.')
        parentId = rootOf(parent)
        // 답글에 단 답글만 상대를 남긴다(서버와 같음)
        if (parent.parentId) replyToUserId = parent.authorId
      }
      const c = {
        id: nextCommentId++,
        postId,
        authorId: userId,
        parentId,
        replyToUserId,
        body: body.body,
        createdAt: now(),
        updatedAt: now(),
      }
      comments.push(c)
      return ok(201, commentView(c, userId))
    }
  }

  if (commentReportMatch && method === 'post') {
    if (!userId) return needLogin()
    const c = comments.find((x) => x.id === Number(commentReportMatch[1]) && !x.deleted)
    if (!c) return error(404, 'COMMENT_NOT_FOUND', '댓글을 찾을 수 없어요.')
    if (!REPORT_REASONS.includes(body.reason))
      return error(
        400,
        'INVALID_REPORT_REASON',
        '신고 사유는 SPAM·ABUSE·SEXUAL·PRIVACY·OTHER 중 하나로 주세요.',
      )
    if (c.authorId === userId)
      return error(403, 'CANNOT_REPORT_OWN_COMMENT', '내 댓글은 신고할 수 없어요.')
    c.reports = c.reports ?? []
    if (c.reports.includes(userId)) return error(409, 'ALREADY_REPORTED', '이미 신고한 댓글이에요.')
    c.reports.push(userId)
    return ok(201, { reported: true })
  }

  if (commentMatch) {
    if (!userId) return needLogin()
    const c = comments.find((x) => x.id === Number(commentMatch[1]) && !x.deleted)
    if (!c) return error(404, 'COMMENT_NOT_FOUND', '댓글을 찾을 수 없어요.')
    if (c.authorId !== userId) return notAuthor()
    if (method === 'patch') {
      if (!String(body.body ?? '').trim())
        return error(400, 'VALIDATION_FAILED', '댓글을 적어 주세요.')
      Object.assign(c, { body: body.body, updatedAt: now() })
      return ok(200, commentView(c, userId))
    }
    if (method === 'delete') {
      // 서버와 같은 규칙: 답글이 달린 원댓글은 자리만 남기고, 삭제된 원댓글의 마지막 답글을 지우면 그 자리도 지운다
      const hasReplies = (id) => comments.some((x) => x.parentId === id)
      if (c.parentId == null && hasReplies(c.id)) {
        c.deleted = true
        return ok(204, null)
      }
      comments.splice(comments.indexOf(c), 1)
      const root = comments.find((x) => x.id === c.parentId)
      if (root?.deleted && !hasReplies(root.id)) comments.splice(comments.indexOf(root), 1)
      return ok(204, null)
    }
  }

  return error(405, 'METHOD_NOT_ALLOWED', '지원하지 않는 요청이에요.')
}
