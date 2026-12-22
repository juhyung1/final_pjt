// JL19 지원 상태의 mock 서버 규칙 (백엔드 ApplicationService·ApplicationController 를 그대로 따른다).
// 화면·http 코드를 불러오지 않는 순수 모듈이라 node 테스트(tests/application-mock.test.mjs)가 직접 규칙을 확인한다.
// 데이터는 메모리에만 있고(새로고침하면 사라진다) 모두 가짜 값이다.
//
// 서버와 같은 규칙: 모두 회원 전용(401 UNAUTHORIZED) · 메모 500자 초과는 400 VALIDATION_FAILED(fieldErrors 에 memo, 값 검사보다 먼저) ·
// status 는 다섯 값뿐 아니면 400 INVALID_STATUS · 지원일은 yyyy-MM-dd 날짜, 2000-01-01~2100-12-31, 지원 예정에는 없음, 아니면 400 INVALID_APPLIED_AT ·
// 없는 공고는 404 POSTING_NOT_FOUND · 처음 저장은 201, 바꾸면 200(통째로 바꾼다: 안 보낸 메모·지원일은 비운다) · 메모는 앞뒤 공백을 지우고 비면 없음 ·
// 조회는 없으면 404 APPLICATION_NOT_FOUND(없는 공고는 404 POSTING_NOT_FOUND) · 삭제는 이미 없어도 204 ·
// 목록은 수정이 최근인 순서(같으면 나중에 만든 것이 먼저), status 거르기, page·size 검사(INVALID_PAGE 가 INVALID_STATUS 보다 먼저).
//
// 실시간 공공기관 공고(/postings/live/{id}/application, 12/22)는 처음 남길 때 공고를 복사해 두고 그 뒤에는 목록을 보지 않는다.
// 복사할 곳이 없으면 404 LIVE_POSTING_NOT_FOUND, 조회는 없으면 늘 404 APPLICATION_NOT_FOUND.
// 목록에는 includeLive 를 준 때만 섞이고, 같은 시각이면 실시간 공고가 먼저다.
import {
  APPLICATION_MEMO_MAX,
  APPLICATION_STATUSES,
  APPLIED_MAX,
  APPLIED_MIN,
  expiredOn,
  isApplicationStatus,
  isRealDate,
} from '../applicationRules.ts'

const reply = (status, data = null) => ({ status, data })
const error = (status, code, message, fieldErrors = []) =>
  reply(status, { code, message, fieldErrors, requestId: 'mock' })
const unauthorized = () => error(401, 'UNAUTHORIZED', '로그인이 필요해요.')
const postingNotFound = () => error(404, 'POSTING_NOT_FOUND', '공고를 찾을 수 없어요.')
const livePostingNotFound = () =>
  error(
    404,
    'LIVE_POSTING_NOT_FOUND',
    '지금은 채용 목록에 없는 공고예요. 마감됐거나 내려갔을 수 있어요.',
  )
const invalidStatus = () =>
  error(
    400,
    'INVALID_STATUS',
    `status 는 ${APPLICATION_STATUSES.map((s) => s.value).join('·')} 중 하나로 주세요.`,
  )
const appliedAtError = (message) => error(400, 'INVALID_APPLIED_AT', message)

const MAX_PAGE_SIZE = 50

/**
 * @param {object} options
 * @param {(postingId: number) => ({ id: number, title: string, company: string, expiresAt: string|null })|null} options.findPosting 공고(없으면 null)
 * @param {(livePostingId: number, userId: number) => ({ title: string, company: string, expiresAt: string|null, snapshot: object })|null} [options.findLive] 실시간 공고를 처음 남길 때 복사할 값(없으면 null)
 * @param {() => string} options.today 오늘 날짜 yyyy-MM-dd (서버는 서울 기준)
 * @param {() => string} options.now 지금 시각 yyyy-MM-ddTHH:mm:ss (저장 시각)
 */
export function createApplicationStore({ findPosting, findLive = () => null, today, now }) {
  // { id, userId, postingId, livePostingId?, copy?, createdAt?, status, memo, appliedAt, updatedAt }
  // 실시간 공고 행은 postingId 가 null 이고 livePostingId·copy·createdAt 이 있다.
  const rows = []
  let nextId = 1

  // target 은 { postingId } 또는 { livePostingId } 다.
  const findRow = (userId, { postingId, livePostingId }) =>
    rows.findIndex(
      (r) =>
        r.userId === userId &&
        (livePostingId ? r.livePostingId === livePostingId : r.postingId === postingId),
    )

  function view(row) {
    const posting = row.livePostingId ? row.copy : findPosting(row.postingId)
    const expiresAt = posting?.expiresAt ?? null
    return {
      id: row.id,
      postingId: row.postingId,
      // 등록 공고 항목에는 키를 넣지 않아 응답이 전과 같다(서버와 같다).
      ...(row.livePostingId ? { livePostingId: row.livePostingId } : {}),
      title: posting?.title ?? '',
      company: posting?.company ?? '',
      expiresAt,
      expired: expiredOn(expiresAt, today()),
      status: row.status,
      memo: row.memo,
      appliedAt: row.appliedAt,
      updatedAt: row.updatedAt,
    }
  }

  function get(userId, target) {
    const row = rows[findRow(userId, target)]
    if (row) return reply(200, view(row))
    return target.livePostingId || findPosting(target.postingId)
      ? error(404, 'APPLICATION_NOT_FOUND', '이 공고에 남긴 지원 상태가 없어요.')
      : postingNotFound()
  }

  function put(userId, target, body) {
    // 서버는 요청 본문 검사(메모 500자)가 서비스보다 먼저다
    if (typeof body?.memo === 'string' && body.memo.length > APPLICATION_MEMO_MAX) {
      return error(400, 'VALIDATION_FAILED', '입력값을 확인해 주세요.', [
        { field: 'memo', reason: `메모는 ${APPLICATION_MEMO_MAX}자까지 적을 수 있어요.` },
      ])
    }
    if (!isApplicationStatus(body?.status)) return invalidStatus()
    let appliedAt = null
    const text = body?.appliedAt
    if (text !== undefined && text !== null && String(text).trim() !== '') {
      const date = String(text).trim()
      if (!isRealDate(date)) return appliedAtError('지원일은 yyyy-MM-dd 날짜로 주세요.')
      if (date < APPLIED_MIN || date > APPLIED_MAX) {
        return appliedAtError(`지원일은 ${APPLIED_MIN}부터 ${APPLIED_MAX} 사이로 주세요.`)
      }
      if (body.status === 'PLANNED') {
        return appliedAtError('지원 예정 상태에는 지원일을 적을 수 없어요.')
      }
      appliedAt = date
    }
    const existing = rows[findRow(userId, target)]
    const { postingId = null, livePostingId } = target
    let copy = null
    if (!livePostingId) {
      if (!findPosting(postingId)) return postingNotFound()
    } else if (!existing) {
      copy = findLive(livePostingId, userId)
      if (!copy) return livePostingNotFound()
    }
    const memo = typeof body.memo === 'string' ? body.memo.trim() : ''
    if (existing) {
      Object.assign(existing, {
        status: body.status,
        memo,
        appliedAt: appliedAt ?? '',
        updatedAt: now(),
      })
      return reply(200, view(existing))
    }
    const row = {
      id: nextId++,
      userId,
      postingId,
      ...(livePostingId ? { livePostingId, copy, createdAt: now() } : {}),
      status: body.status,
      memo,
      appliedAt: appliedAt ?? '',
      updatedAt: now(),
    }
    rows.push(row)
    return reply(201, view(row))
  }

  function remove(userId, target) {
    const index = findRow(userId, target)
    if (index >= 0) rows.splice(index, 1)
    return reply(204)
  }

  function list(userId, params = {}) {
    const page = Number(params.page ?? 0)
    const size = Number(params.size ?? 20)
    if (
      !Number.isInteger(page) ||
      page < 0 ||
      !Number.isInteger(size) ||
      size < 1 ||
      size > MAX_PAGE_SIZE
    ) {
      return error(400, 'INVALID_PAGE', `page 는 0 이상, size 는 1~${MAX_PAGE_SIZE} 사이로 주세요.`)
    }
    const status =
      params.status === undefined || String(params.status).trim() === '' ? null : params.status
    if (status !== null && !isApplicationStatus(status)) return invalidStatus()
    const includeLive = String(params.includeLive) === 'true'
    const mine = rows
      .filter(
        (r) =>
          r.userId === userId &&
          (includeLive || !r.livePostingId) &&
          (status === null || r.status === status),
      )
      .sort((a, b) => {
        if (a.updatedAt !== b.updatedAt) return a.updatedAt < b.updatedAt ? 1 : -1
        return Number(!!b.livePostingId) - Number(!!a.livePostingId) || b.id - a.id
      })
    return reply(200, {
      content: mine.slice(page * size, (page + 1) * size).map(view),
      page,
      size,
      totalElements: mine.length,
    })
  }

  /** 맞는 요청이 없으면 null. 맞으면 { status, data }. */
  function handle({ method, url, params = {}, body = {}, userId }) {
    const onPosting = url.match(/^\/postings\/(live\/)?(\d+)\/application$/)
    const onList = url === '/applications'
    if (!onPosting && !onList) return null
    if (userId === null || userId === undefined) return unauthorized()
    if (onList) return method === 'get' ? list(userId, params) : null
    const id = Number(onPosting[2])
    const target = onPosting[1] ? { livePostingId: id } : { postingId: id }
    if (method === 'get') return get(userId, target)
    if (method === 'put') return put(userId, target, body)
    if (method === 'delete') return remove(userId, target)
    return null
  }

  /** 남긴 지원 상태의 실시간 공고 사본 { snapshot, savedAt }. 없으면 null. */
  function liveCopy(userId, livePostingId) {
    const row = rows[findRow(userId, { livePostingId })]
    return row ? { snapshot: row.copy.snapshot, savedAt: row.createdAt } : null
  }

  return { handle, liveCopy }
}
