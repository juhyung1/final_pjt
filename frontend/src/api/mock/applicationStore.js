// JL19 지원 상태의 mock 서버 규칙 (백엔드 ApplicationService·ApplicationController 를 그대로 따른다).
// 화면·http 코드를 불러오지 않는 순수 모듈이라 node 테스트(tests/application-mock.test.mjs)가 직접 규칙을 확인한다.
// 데이터는 메모리에만 있고(새로고침하면 사라진다) 모두 가짜 값이다.
//
// 서버와 같은 규칙: 모두 회원 전용(401 UNAUTHORIZED) · 메모 500자 초과는 400 VALIDATION_FAILED(fieldErrors 에 memo, 값 검사보다 먼저) ·
// status 는 다섯 값뿐 아니면 400 INVALID_STATUS · 지원일은 yyyy-MM-dd 날짜, 2000-01-01~2100-12-31, 지원 예정에는 없음, 아니면 400 INVALID_APPLIED_AT ·
// 없는 공고는 404 POSTING_NOT_FOUND · 처음 저장은 201, 바꾸면 200(통째로 바꾼다: 안 보낸 메모·지원일은 비운다) · 메모는 앞뒤 공백을 지우고 비면 없음 ·
// 조회는 없으면 404 APPLICATION_NOT_FOUND(없는 공고는 404 POSTING_NOT_FOUND) · 삭제는 이미 없어도 204 ·
// 목록은 수정이 최근인 순서(같으면 나중에 만든 것이 먼저), status 거르기, page·size 검사(INVALID_PAGE 가 INVALID_STATUS 보다 먼저).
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
 * @param {() => string} options.today 오늘 날짜 yyyy-MM-dd (서버는 서울 기준)
 * @param {() => string} options.now 지금 시각 yyyy-MM-ddTHH:mm:ss (저장 시각)
 */
export function createApplicationStore({ findPosting, today, now }) {
  const rows = [] // { id, userId, postingId, status, memo, appliedAt, updatedAt }
  let nextId = 1

  function view(row) {
    const posting = findPosting(row.postingId)
    const expiresAt = posting?.expiresAt ?? null
    return {
      id: row.id,
      postingId: row.postingId,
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

  function get(userId, postingId) {
    const row = rows.find((r) => r.userId === userId && r.postingId === postingId)
    if (row) return reply(200, view(row))
    return findPosting(postingId)
      ? error(404, 'APPLICATION_NOT_FOUND', '이 공고에 남긴 지원 상태가 없어요.')
      : postingNotFound()
  }

  function put(userId, postingId, body) {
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
    if (!findPosting(postingId)) return postingNotFound()
    const memo = typeof body.memo === 'string' ? body.memo.trim() : ''
    const existing = rows.find((r) => r.userId === userId && r.postingId === postingId)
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
      status: body.status,
      memo,
      appliedAt: appliedAt ?? '',
      updatedAt: now(),
    }
    rows.push(row)
    return reply(201, view(row))
  }

  function remove(userId, postingId) {
    const index = rows.findIndex((r) => r.userId === userId && r.postingId === postingId)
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
    const mine = rows
      .filter((r) => r.userId === userId && (status === null || r.status === status))
      .sort((a, b) =>
        a.updatedAt === b.updatedAt ? b.id - a.id : a.updatedAt < b.updatedAt ? 1 : -1,
      )
    return reply(200, {
      content: mine.slice(page * size, (page + 1) * size).map(view),
      page,
      size,
      totalElements: mine.length,
    })
  }

  /** 맞는 요청이 없으면 null. 맞으면 { status, data }. */
  function handle({ method, url, params = {}, body = {}, userId }) {
    const onPosting = url.match(/^\/postings\/(\d+)\/application$/)
    const onList = url === '/applications'
    if (!onPosting && !onList) return null
    if (userId === null || userId === undefined) return unauthorized()
    if (onList) return method === 'get' ? list(userId, params) : null
    const postingId = Number(onPosting[1])
    if (method === 'get') return get(userId, postingId)
    if (method === 'put') return put(userId, postingId, body)
    if (method === 'delete') return remove(userId, postingId)
    return null
  }

  return { handle }
}
