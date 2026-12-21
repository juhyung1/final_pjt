// JL15 멘토 공유의 mock 서버 규칙 (백엔드 ShareService·SharedViewService 를 그대로 따른다).
// 화면·http 코드를 불러오지 않는 순수 모듈이라 node 테스트(tests/share-mock.test.mjs)가 직접 규칙을 확인한다.
// 데이터는 메모리에만 있고 모두 가짜 값이다. 서버와 달리 토큰 해시 대신 토큰 원문을 들고 있다(저장소 밖으로 나가지 않는다).
//
// 서버와 같은 규칙: 토큰 형식이 틀리면 조회 없이 404, 회수가 만료보다 앞서(회수=404, 만료=410), 근거 경험은 켠 경우에만 키가 있고,
// 열려 있는 공유는 5개까지(SHARE_LIMIT), 다시 만들기는 옛 링크를 닫고 새 링크를 만들되 새 링크를 못 만들면 옛 링크도 그대로다.
// 화면을 눌러 보기 위한 가짜 링크 세 개(주인 없음): 만료·회수·근거 삭제 상태를 멘토 화면에서 볼 수 있다. 모두 DEMO_TOKENS 에 있다.
import {
  ANONYMOUS_NAME,
  DEFAULT_EXPIRY_DAYS,
  EXPIRY_DAYS,
  MAX_OPEN_SHARES,
  isWellFormedToken,
} from '../shareRules.ts'

const reply = (status, data = null) => ({ status, data })
const error = (status, code, message, fieldErrors = []) =>
  reply(status, { code, message, fieldErrors, requestId: 'mock' })
const notFound = () =>
  error(404, 'SHARE_NOT_FOUND', '이 링크는 볼 수 없어요. 링크가 틀렸거나 주인이 닫았을 수 있어요.')
const expiredError = () =>
  error(410, 'SHARE_EXPIRED', '링크가 만료됐어요. 보낸 사람에게 새 링크를 요청하세요.')
const unavailable = () =>
  error(410, 'SHARE_UNAVAILABLE', '공유한 분석의 근거가 지워져서 더는 볼 수 없어요.')

/** 가짜 멘토 링크. 43자 형식을 맞춘 가짜 값이다. */
export const DEMO_TOKENS = {
  expired: 'expired'.padEnd(43, 'x'),
  revoked: 'revoked'.padEnd(43, 'x'),
  unavailable: 'unavailable'.padEnd(43, 'x'),
}

const pad = (n) => String(n).padStart(2, '0')
function formatLocal(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}
const defaultNow = () => formatLocal(new Date())
function addDays(iso, days) {
  const date = new Date(iso)
  date.setDate(date.getDate() + days)
  return formatLocal(date)
}

const BASE64URL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
function randomToken() {
  const bytes = new Uint8Array(43)
  globalThis.crypto.getRandomValues(bytes)
  return [...bytes].map((b) => BASE64URL[b % 64]).join('')
}

/**
 * @param {object} options
 * @param {(analysisId: number, userId: number) => object|null} options.lookupAnalysis
 *   분석 한 건 { id, status, periodStart, periodEnd, scores: [{ jobRoleId, jobRoleName, experienceScore, preferenceScore, quadrant, holdReason, evidenceCount }] }.
 *   없거나 남의 것이면 null.
 * @param {(analysis: object, jobRoleId: number) => Array<object>} [options.lookupExperiences]
 *   그 직무의 근거 경험 [{ doneDate, type, task, competencies: [{ name, level }] }]. 근거 경험을 켠 공유에서만 부른다.
 * @param {Record<number, {nickname: string}>} options.users 공유한 사람의 닉네임
 * @param {() => string} [options.now] 'YYYY-MM-DDTHH:mm:ss'
 * @param {() => string} [options.newToken] 43자 토큰 (기본은 무작위 가짜 값)
 */
export function createShareStore({
  lookupAnalysis,
  lookupExperiences = () => [],
  users,
  now = defaultNow,
  newToken = randomToken,
}) {
  let nextId = 1
  const shares = [] // { id, ownerId, analysisId, jobRoleId, includeExperiences, showNickname, token, expiresAt, revokedAt, viewCount, lastViewedAt, createdAt }

  function seed(token, patch) {
    shares.push({
      id: nextId++,
      ownerId: 0, // 아무도 아닌 주인: 어느 목록에도 나오지 않는다
      analysisId: 0,
      jobRoleId: 1,
      includeExperiences: false,
      showNickname: false,
      token,
      expiresAt: '2099-01-01T00:00:00',
      revokedAt: null,
      viewCount: 0,
      lastViewedAt: null,
      createdAt: '2026-12-01T09:00:00',
      ...patch,
    })
  }
  seed(DEMO_TOKENS.expired, { expiresAt: '2026-12-02T09:00:00' })
  seed(DEMO_TOKENS.revoked, { revokedAt: '2026-12-02T10:00:00' })
  seed(DEMO_TOKENS.unavailable, {}) // 분석(0번)이 없어 근거가 지워진 것과 같다

  const isOpen = (share, at) => share.revokedAt === null && share.expiresAt > at
  const statusOf = (share, at) =>
    share.revokedAt !== null ? 'REVOKED' : share.expiresAt > at ? 'OPEN' : 'EXPIRED'
  const openCount = (userId, at) =>
    shares.filter((s) => s.ownerId === userId && isOpen(s, at)).length

  function roleName(share) {
    return (
      lookupAnalysis(share.analysisId, share.ownerId)?.scores.find(
        (s) => s.jobRoleId === share.jobRoleId,
      )?.jobRoleName ?? ''
    )
  }

  function item(share, at) {
    return {
      id: share.id,
      jobRole: { id: share.jobRoleId, name: roleName(share) },
      status: statusOf(share, at),
      expiresAt: share.expiresAt,
      createdAt: share.createdAt,
      lastViewedAt: share.lastViewedAt,
      viewCount: share.viewCount,
      includeExperiences: share.includeExperiences,
      showNickname: share.showNickname,
      // 서버처럼 열려 있는 링크만 복사할 수 있고, 가린 링크는 끝 4글자만 보인다
      copyable: isOpen(share, at),
      maskedLink: isOpen(share, at) ? `/shared/••••••••${share.token.slice(-4)}` : null,
    }
  }

  /** 만료 일수 검사. 비우면 7, 1·7·30 말고는 400 INVALID_EXPIRY (서버 ShareService.expiryDays) */
  function expiryDays(requested) {
    if (requested === undefined || requested === null) return { days: DEFAULT_EXPIRY_DAYS }
    if (!EXPIRY_DAYS.includes(requested)) {
      return { failure: error(400, 'INVALID_EXPIRY', '만료는 1일, 7일, 30일 중에서 골라 주세요.') }
    }
    return { days: requested }
  }

  /** 공유할 수 있는 분석인지 (서버 requireShareable): 직무가 그 분석에 있고, 근거 원본이 지워지지 않았다. */
  function shareable(analysis, jobRoleId) {
    if (!analysis.scores.some((s) => s.jobRoleId === jobRoleId)) {
      return error(404, 'JOB_ROLE_NOT_FOUND', '이 분석에 없는 직무예요.')
    }
    if (analysis.status === 'INVALIDATED') {
      return error(
        409,
        'ANALYSIS_INVALIDATED',
        '근거로 쓴 기록이 지워져서 이 분석은 공유할 수 없어요. 다시 분석해 주세요.',
      )
    }
    return null
  }

  const limitError = () =>
    error(
      409,
      'SHARE_LIMIT',
      `열려 있는 공유는 ${MAX_OPEN_SHARES}개까지예요. 쓰지 않는 링크를 회수한 뒤 다시 만들어 주세요.`,
    )

  function insert(userId, analysisId, jobRoleId, includeExperiences, showNickname, days, at) {
    const share = {
      id: nextId++,
      ownerId: userId,
      analysisId,
      jobRoleId,
      includeExperiences,
      showNickname,
      token: newToken(),
      expiresAt: addDays(at, days),
      revokedAt: null,
      viewCount: 0,
      lastViewedAt: null,
      createdAt: at,
    }
    shares.push(share)
    return reply(201, {
      id: share.id,
      token: share.token,
      sharePath: `/shared/${share.token}`,
      expiresAt: share.expiresAt,
    })
  }

  function create(userId, body) {
    const errors = []
    if (!Number.isInteger(body.analysisId) || body.analysisId < 1)
      errors.push({ field: 'analysisId', reason: '필수값' })
    if (!Number.isInteger(body.jobRoleId) || body.jobRoleId < 1)
      errors.push({ field: 'jobRoleId', reason: '필수값' })
    if (errors.length) return error(400, 'VALIDATION_FAILED', '입력값을 확인해 주세요.', errors)
    const expiry = expiryDays(body.expiresInDays)
    if (expiry.failure) return expiry.failure
    const analysis = lookupAnalysis(body.analysisId, userId)
    if (!analysis) return error(404, 'ANALYSIS_NOT_FOUND', '분석을 찾을 수 없어요.')
    const blocked = shareable(analysis, body.jobRoleId)
    if (blocked) return blocked
    const at = now()
    if (openCount(userId, at) >= MAX_OPEN_SHARES) return limitError()
    return insert(
      userId,
      analysis.id,
      body.jobRoleId,
      body.includeExperiences === true,
      body.showNickname === true,
      expiry.days,
      at,
    )
  }

  function list(userId, params) {
    const page = params?.page === undefined ? 0 : Number(params.page)
    const size = params?.size === undefined ? 20 : Number(params.size)
    if (!Number.isInteger(page) || !Number.isInteger(size) || page < 0 || size < 1 || size > 50) {
      return error(400, 'INVALID_PAGE', 'page 는 0 이상, size 는 1~50 사이로 주세요.')
    }
    const at = now()
    // 최근 만든 순 (서버 ORDER BY created_at DESC, id DESC)
    const mine = shares
      .filter((s) => s.ownerId === userId)
      .sort((a, b) =>
        a.createdAt === b.createdAt ? b.id - a.id : a.createdAt < b.createdAt ? 1 : -1,
      )
    return reply(200, {
      content: mine.slice(page * size, page * size + size).map((s) => item(s, at)),
      page,
      size,
      totalElements: mine.length,
      // 쪽과 상관없는 전체 기준(서버 ShareListResponse.openCount, 한도 검사와 같은 조건)
      openCount: openCount(userId, at),
    })
  }

  function revoke(userId, id) {
    const share = shares.find((s) => s.id === id && s.ownerId === userId)
    if (!share) return error(404, 'SHARE_NOT_FOUND', '공유 링크를 찾을 수 없어요.')
    const at = now()
    if (isOpen(share, at)) share.revokedAt = at // 이미 회수·만료된 행은 그대로 두고 204
    return reply(204)
  }

  function renew(userId, id, body) {
    const expiry = expiryDays(body?.expiresInDays)
    if (expiry.failure) return expiry.failure
    const old = shares.find((s) => s.id === id && s.ownerId === userId)
    if (!old) return error(404, 'SHARE_NOT_FOUND', '공유 링크를 찾을 수 없어요.')
    const analysis = lookupAnalysis(old.analysisId, userId)
    if (!analysis) return error(404, 'ANALYSIS_NOT_FOUND', '분석을 찾을 수 없어요.')
    const blocked = shareable(analysis, old.jobRoleId)
    if (blocked) return blocked
    const at = now()
    // 옛 행을 회수한 뒤의 열린 개수로 한도를 본다(열린 5개 중 하나를 다시 만드는 것은 한도에 걸리지 않는다).
    // 새 링크를 못 만들면 서버는 트랜잭션이 되돌아가 옛 링크가 그대로 열려 있으므로, 실제로 닫는 것은 한도를 통과한 뒤다.
    const openAfterRevoke = openCount(userId, at) - (isOpen(old, at) ? 1 : 0)
    if (openAfterRevoke >= MAX_OPEN_SHARES) return limitError()
    if (isOpen(old, at)) old.revokedAt = at
    return insert(
      userId,
      old.analysisId,
      old.jobRoleId,
      old.includeExperiences,
      old.showNickname,
      expiry.days,
      at,
    )
  }

  /** 복사용 주소 (서버 ShareService.url): 열려 있는 내 링크만. 남의 것 404, 회수·만료 409 SHARE_NOT_OPEN. */
  function copyUrl(userId, id) {
    const share = shares.find((s) => s.id === id && s.ownerId === userId)
    if (!share) return error(404, 'SHARE_NOT_FOUND', '공유 링크를 찾을 수 없어요.')
    if (!isOpen(share, now())) {
      return error(409, 'SHARE_NOT_OPEN', '회수하거나 만료된 링크는 복사할 수 없어요.')
    }
    return reply(200, { id: share.id, sharePath: `/shared/${share.token}` })
  }

  /** 연장 (서버 ShareService.extend): max(지금, 만료) + days, 지금부터 90일까지. 회수된 링크는 409 SHARE_REVOKED. */
  function extend(userId, id, body) {
    if (!EXPIRY_DAYS.includes(body?.days)) {
      return error(400, 'INVALID_EXPIRY', '연장할 기간을 1일, 7일, 30일 중에서 골라 주세요.')
    }
    const share = shares.find((s) => s.id === id && s.ownerId === userId)
    if (!share) return error(404, 'SHARE_NOT_FOUND', '공유 링크를 찾을 수 없어요.')
    if (share.revokedAt !== null) {
      return error(409, 'SHARE_REVOKED', '회수한 링크는 연장할 수 없어요.')
    }
    const at = now()
    const wasOpen = share.expiresAt > at
    if (!wasOpen && openCount(userId, at) >= MAX_OPEN_SHARES) return limitError()
    const cap = addDays(at, 90)
    const next = addDays(wasOpen ? share.expiresAt : at, body.days)
    share.expiresAt = next > cap ? cap : next
    return reply(200, { id: share.id, status: 'OPEN', expiresAt: share.expiresAt })
  }

  /** 공개 조회: 형식 → 토큰 → 회수(404) → 만료(410) → 분석·직무·근거 삭제(410 SHARE_UNAVAILABLE) → 열람 횟수 */
  function view(token) {
    if (!isWellFormedToken(token)) return notFound()
    const share = shares.find((s) => s.token === token)
    if (!share || share.revokedAt !== null) return notFound()
    const at = now()
    if (share.expiresAt <= at) return expiredError()
    const analysis = lookupAnalysis(share.analysisId, share.ownerId)
    if (!analysis) return unavailable()
    const score = analysis.scores.find((s) => s.jobRoleId === share.jobRoleId)
    if (!score || analysis.status === 'INVALIDATED') return unavailable()
    const body = {
      jobRoleName: score.jobRoleName,
      periodStart: analysis.periodStart,
      periodEnd: analysis.periodEnd,
      status: analysis.status,
      experienceScore: score.experienceScore ?? null,
      preferenceScore: score.preferenceScore ?? null,
      quadrant: score.quadrant ?? null,
      holdReason: score.holdReason ?? null,
      evidenceCount: score.evidenceCount ?? 0,
      sharedBy: share.showNickname
        ? (users[share.ownerId]?.nickname ?? ANONYMOUS_NAME)
        : ANONYMOUS_NAME,
      expiresAt: share.expiresAt,
    }
    // 근거 경험은 켠 경우에만 키가 있다. 허용 목록 필드(날짜·종류·작업·역량 이름과 단계)만 복사한다.
    if (share.includeExperiences) {
      body.experiences = lookupExperiences(analysis, share.jobRoleId).map((e) => ({
        doneDate: e.doneDate,
        type: e.type,
        task: e.task,
        competencies: (e.competencies ?? []).map((t) => ({ name: t.name, level: t.level })),
      }))
    }
    share.viewCount += 1
    share.lastViewedAt = at
    return reply(200, body)
  }

  /**
   * 맞는 요청이 없으면 null. 맞으면 { status, data }.
   * @param {{ method: string, url: string, params?: object, body?: object, userId: number|null }} req
   */
  function handle({ method, url, params, body = {}, userId }) {
    const shared = url.match(/^\/shared\/([^/]+)$/)
    if (shared) {
      if (method !== 'get') return null
      return view(decodeURIComponent(shared[1]))
    }
    const match = url.match(/^\/shares(?:\/(\d+)(\/renew|\/extend|\/url)?)?$/)
    if (!match) return null
    if (userId === null || userId === undefined) {
      return error(401, 'UNAUTHORIZED', '로그인이 필요해요.')
    }
    const [, idText, renewSegment] = match
    if (!idText) {
      if (method === 'post') return create(userId, body)
      if (method === 'get') return list(userId, params)
      return null
    }
    const id = Number(idText)
    if (renewSegment === '/url') return method === 'get' ? copyUrl(userId, id) : null
    if (renewSegment === '/extend') return method === 'post' ? extend(userId, id, body) : null
    if (renewSegment) return method === 'post' ? renew(userId, id, body) : null
    return method === 'delete' ? revoke(userId, id) : null
  }

  return { handle }
}
