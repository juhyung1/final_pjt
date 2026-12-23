// JL20 내 일정의 mock 서버 규칙 (백엔드 ScheduleService·ScheduleController 를 그대로 따른다).
// 화면·http 코드를 불러오지 않는 순수 모듈이라 node 테스트(tests/schedule-mock.test.mjs)가 직접 규칙을 확인한다.
// 데이터는 메모리에만 있고(새로고침하면 사라진다) 모두 가짜 값이다.
//
// 서버와 같은 규칙: 모두 회원 전용(401 UNAUTHORIZED) · 제목 없음·100자 초과, 메모 500자 초과, 공고 번호 0 이하는 400 VALIDATION_FAILED(fieldErrors 에 칸 이름, 값 검사보다 먼저) ·
// type 은 세 값뿐 아니면 400 INVALID_SCHEDULE_TYPE · 날짜는 필수, yyyy-MM-dd 날짜, 2000-01-01~2100-12-31, 아니면 400 INVALID_SCHEDULE_DATE ·
// 시각은 선택, HH:mm(00:00~23:59)만, 아니면 400 INVALID_SCHEDULE_TIME · 검사 순서는 종류 → 날짜 → 시각 → 공고 존재(404 POSTING_NOT_FOUND) → 개수(409 SCHEDULE_LIMIT) ·
// 제목·메모는 앞뒤 공백을 지우고 메모가 비면 없음 · 만들기는 201, 바꾸기(PATCH)는 통째로 바꾼다(안 보낸 시각·메모·공고는 비운다) ·
// 만들 때는 livePostingId(실시간 공공기관 공고 면접 일정)도 받는다. 공고 둘을 함께 주면 400 VALIDATION_FAILED,
// 내 관심 공고·지원 상태에 없는 번호면 404 POSTING_NOT_FOUND. 바꾸기는 livePostingId 를 보지 않는다 ·
// 남의 일정·없는 일정은 바꾸기·지우기 모두 404 SCHEDULE_NOT_FOUND(일정 404 가 공고 404 보다 먼저) · 지우기는 204, 다시 지우면 404 ·
// 목록은 from·to 가 둘 다 있고 날짜이고 from <= to 이고 366일 이하이고 2000~2100년 안이어야 하며 아니면 400 INVALID_DATE_RANGE,
// 날짜 → 시각(미정이 먼저) → id 순서.
import {
  SCHEDULE_DATE_MAX,
  SCHEDULE_DATE_MIN,
  SCHEDULE_MAX_PER_USER,
  SCHEDULE_MEMO_MAX,
  SCHEDULE_TITLE_MAX,
  SCHEDULE_TYPES,
  isScheduleDate,
  isScheduleTime,
  isScheduleType,
  SCHEDULE_ERROR_MESSAGES,
} from '../scheduleRules.ts'

const RANGE_MAX_DAYS = 366

const reply = (status, data = null) => ({ status, data })
const error = (status, code, message, fieldErrors = []) =>
  reply(status, { code, message, fieldErrors, requestId: 'mock' })
const unauthorized = () => error(401, 'UNAUTHORIZED', '로그인이 필요해요.')
const postingNotFound = () => error(404, 'POSTING_NOT_FOUND', '공고를 찾을 수 없어요.')
const scheduleNotFound = () => error(404, 'SCHEDULE_NOT_FOUND', '일정을 찾을 수 없어요.')
const badRequest = (code, message) => error(400, code, message)

const dayNumber = (text) => {
  const [y, m, d] = text.split('-').map(Number)
  return Date.UTC(y, m - 1, d) / 86400000
}

/**
 * @param {object} options
 * @param {(postingId: number) => ({ id: number, title: string })|null} options.findPosting 공고(없으면 null)
 * @param {(userId: number, livePostingId: number) => boolean} [options.ownsLivePosting] 내가 저장했거나 지원 상태를 남긴 실시간 공고인지
 */
export function createScheduleStore({ findPosting, ownsLivePosting = () => false }) {
  const rows = [] // { id, userId, type, title, scheduleDate, scheduleTime, memo, postingId, livePostingId?, source? }
  let nextId = 1

  function view(row) {
    const posting = row.postingId === null ? null : findPosting(row.postingId)
    return {
      id: row.id,
      type: row.type,
      title: row.title,
      scheduleDate: row.scheduleDate,
      scheduleTime: row.scheduleTime,
      memo: row.memo,
      postingId: row.postingId,
      postingTitle: posting?.title ?? null,
      company: posting?.company ?? null,
      // 실시간 공공기관 공고를 저장해 만든 일정에만 있다(서버와 같다).
      ...(row.livePostingId ? { livePostingId: row.livePostingId } : {}),
    }
  }

  /** 실시간 공공기관 공고를 저장할 때의 마감 일정(서버 LiveScrapDeadlineService 와 같은 규칙). 새로 넣었으면 true. */
  function addLiveDeadline(userId, { livePostingId, title, date, today }) {
    if (!date || date < today) return false
    const mine = rows.filter((r) => r.userId === userId)
    if (mine.some((r) => r.livePostingId === livePostingId && r.type === 'DEADLINE')) return false
    if (mine.length >= SCHEDULE_MAX_PER_USER) return false
    rows.push({
      id: nextId++,
      userId,
      type: 'DEADLINE',
      title,
      scheduleDate: date,
      scheduleTime: null,
      memo: null,
      postingId: null,
      livePostingId,
      source: 'SCRAP',
    })
    return true
  }

  /** 저장을 풀 때 자동으로 만든 것만 지운다. 직접 고친 일정은 남는다. */
  function removeLiveDeadline(userId, livePostingId) {
    const index = rows.findIndex(
      (r) => r.userId === userId && r.livePostingId === livePostingId && r.source === 'SCRAP',
    )
    if (index >= 0) rows.splice(index, 1)
  }

  /** 서버의 @Valid(VALIDATION_FAILED)와 서비스 값 검사를 같은 순서로. 문제가 있으면 오류 응답, 없으면 { value }. */
  function parse(body) {
    const fieldErrors = []
    const title = body?.title
    if (typeof title !== 'string' || title.trim() === '') {
      fieldErrors.push({ field: 'title', reason: '제목을 입력해 주세요.' })
    } else if (title.length > SCHEDULE_TITLE_MAX) {
      fieldErrors.push({
        field: 'title',
        reason: `제목은 ${SCHEDULE_TITLE_MAX}자까지 적을 수 있어요.`,
      })
    }
    if (typeof body?.memo === 'string' && body.memo.length > SCHEDULE_MEMO_MAX) {
      fieldErrors.push({
        field: 'memo',
        reason: `메모는 ${SCHEDULE_MEMO_MAX}자까지 적을 수 있어요.`,
      })
    }
    const postingId = body?.postingId ?? null
    if (postingId !== null && !(Number.isInteger(postingId) && postingId > 0)) {
      fieldErrors.push({ field: 'postingId', reason: '공고 번호를 확인해 주세요.' })
    }
    const livePostingId = body?.livePostingId ?? null
    if (livePostingId !== null && !(Number.isInteger(livePostingId) && livePostingId > 0)) {
      fieldErrors.push({ field: 'livePostingId', reason: '공고 번호를 확인해 주세요.' })
    }
    if (fieldErrors.length)
      return { response: error(400, 'VALIDATION_FAILED', '입력값을 확인해 주세요.', fieldErrors) }

    if (!isScheduleType(body.type)) {
      return {
        response: badRequest(
          'INVALID_SCHEDULE_TYPE',
          `type 은 ${SCHEDULE_TYPES.map((t) => t.value).join('·')} 중 하나로 주세요.`,
        ),
      }
    }
    const date = typeof body.scheduleDate === 'string' ? body.scheduleDate.trim() : ''
    if (!date)
      return { response: badRequest('INVALID_SCHEDULE_DATE', '일정 날짜를 yyyy-MM-dd 로 주세요.') }
    if (!isScheduleDate(date)) {
      return {
        response: badRequest(
          'INVALID_SCHEDULE_DATE',
          `일정 날짜는 ${SCHEDULE_DATE_MIN}부터 ${SCHEDULE_DATE_MAX} 사이의 날짜로 주세요.`,
        ),
      }
    }
    const time = typeof body.scheduleTime === 'string' ? body.scheduleTime.trim() : ''
    if (time && !isScheduleTime(time)) {
      return {
        response: badRequest('INVALID_SCHEDULE_TIME', '일정 시각은 HH:mm(00:00~23:59)으로 주세요.'),
      }
    }
    const memo = typeof body.memo === 'string' ? body.memo.trim() : ''
    return {
      value: {
        type: body.type,
        title: title.trim(),
        scheduleDate: date,
        scheduleTime: time || null,
        memo: memo || null,
        postingId,
      },
    }
  }

  function create(userId, body) {
    const parsed = parse(body)
    if (parsed.response) return parsed.response
    const { value } = parsed
    const livePostingId = body.livePostingId ?? null
    if (value.postingId !== null && livePostingId !== null) {
      return badRequest('VALIDATION_FAILED', '일정에는 공고를 하나만 연결할 수 있어요.')
    }
    if (value.postingId !== null && !findPosting(value.postingId)) return postingNotFound()
    if (livePostingId !== null && !ownsLivePosting(userId, livePostingId)) return postingNotFound()
    if (rows.filter((r) => r.userId === userId).length >= SCHEDULE_MAX_PER_USER) {
      return error(409, 'SCHEDULE_LIMIT', SCHEDULE_ERROR_MESSAGES.SCHEDULE_LIMIT)
    }
    const row = { id: nextId++, userId, ...value, ...(livePostingId ? { livePostingId } : {}) }
    rows.push(row)
    return reply(201, view(row))
  }

  function update(userId, id, body) {
    const parsed = parse(body)
    if (parsed.response) return parsed.response
    const row = rows.find((r) => r.id === id && r.userId === userId)
    if (!row) return scheduleNotFound()
    if (parsed.value.postingId !== null && !findPosting(parsed.value.postingId))
      return postingNotFound()
    Object.assign(row, parsed.value, { source: null })
    // 등록 공고에 다시 연결하면 실시간 공공기관 공고와의 연결은 푼다(서버와 같다).
    if (parsed.value.postingId !== null) row.livePostingId = undefined
    return reply(200, view(row))
  }

  function remove(userId, id) {
    const index = rows.findIndex((r) => r.id === id && r.userId === userId)
    if (index < 0) return scheduleNotFound()
    rows.splice(index, 1)
    return reply(204)
  }

  function rangeDate(text, name) {
    const value = typeof text === 'string' ? text.trim() : ''
    if (!value)
      return { response: badRequest('INVALID_DATE_RANGE', `${name} 를 yyyy-MM-dd 로 주세요.`) }
    if (!isScheduleDate(value)) {
      return {
        response: badRequest(
          'INVALID_DATE_RANGE',
          `${name} 는 ${SCHEDULE_DATE_MIN}부터 ${SCHEDULE_DATE_MAX} 사이의 날짜로 주세요.`,
        ),
      }
    }
    return { value }
  }

  function list(userId, params = {}) {
    const from = rangeDate(params.from, 'from')
    if (from.response) return from.response
    const to = rangeDate(params.to, 'to')
    if (to.response) return to.response
    if (from.value > to.value)
      return badRequest('INVALID_DATE_RANGE', 'from 은 to 보다 늦을 수 없어요.')
    if (dayNumber(to.value) - dayNumber(from.value) + 1 > RANGE_MAX_DAYS) {
      return badRequest('INVALID_DATE_RANGE', `한 번에 ${RANGE_MAX_DAYS}일까지만 볼 수 있어요.`)
    }
    const mine = rows
      .filter(
        (r) => r.userId === userId && r.scheduleDate >= from.value && r.scheduleDate <= to.value,
      )
      .sort((a, b) => {
        if (a.scheduleDate !== b.scheduleDate) return a.scheduleDate < b.scheduleDate ? -1 : 1
        // 시각 미정이 그날의 맨 앞
        if (a.scheduleTime !== b.scheduleTime) {
          if (a.scheduleTime === null) return -1
          if (b.scheduleTime === null) return 1
          return a.scheduleTime < b.scheduleTime ? -1 : 1
        }
        return a.id - b.id
      })
    return reply(200, { items: mine.map(view) })
  }

  /** 맞는 요청이 없으면 null. 맞으면 { status, data }. */
  function handle({ method, url, params = {}, body = {}, userId }) {
    const match = url.match(/^\/schedules(?:\/(\d+))?$/)
    if (!match) return null
    if (userId === null || userId === undefined) return unauthorized()
    const id = match[1] === undefined ? null : Number(match[1])
    if (id === null) {
      if (method === 'get') return list(userId, params)
      if (method === 'post') return create(userId, body)
      return null
    }
    if (method === 'patch') return update(userId, id, body)
    if (method === 'delete') return remove(userId, id)
    return null
  }

  return { handle, addLiveDeadline, removeLiveDeadline }
}
