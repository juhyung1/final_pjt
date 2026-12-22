// 실시간 공공기관 공고의 상세·관심 저장과, 등록 공고까지 합친 관심 목록의 mock 응답
// (백엔드 LivePostingController·LiveScrapController·SavedPostingController). adapter.js 가 공고 mock 보다 먼저 부른다.
// 긴 글은 화면 확인용 가짜 값이다. 데이터는 메모리에만 있어서 새로고침하면 사라진다.
import { todayText, validateScrap } from '../postings'
import { livePostings, nowText, savedScrapViews } from './postings'
import { addLiveDeadlineSchedule, removeLiveDeadlineSchedule } from './schedules'
import { scrapDeadlineTitle } from './scrapDeadlineTitle'

const liveScraps = []
let nextId = 1

const error = (status, code, message, fieldErrors = []) => ({
  status,
  data: { code, message, fieldErrors, requestId: 'mock' },
})
const unauthorized = () => error(401, 'UNAUTHORIZED', '로그인이 필요해요.')
const notListed = () =>
  error(
    404,
    'LIVE_POSTING_NOT_FOUND',
    '지금은 채용 목록에 없는 공고예요. 마감됐거나 내려갔을 수 있어요.',
  )
const scrapNotFound = () => error(404, 'SCRAP_NOT_FOUND', '관심 공고를 찾을 수 없어요.')

const find = (id) => livePostings('').find((p) => p.id === id)

/** 상세에만 있는 값(가짜). */
function detailOf(posting) {
  return {
    ...posting,
    qualification: `□ 학력·전공 제한 없음 (예시)
□ 정보처리 관련 자격 또는 같은 수준의 경험
  - 마감일 기준으로 판단해요
□ 임용 결격 사유가 없는 사람`,
    preference: `○ 정보처리기사 보유자 (예시)
○ 공공 정보시스템 운영 경험`,
    preferenceCondition: '장애인,취업지원대상자',
    process: `① 서류 전형
② 필기 전형
③ 면접 전형
④ 최종 합격`,
    disqualification: `○ 국가공무원법 제33조의 결격 사유에 해당하는 사람 (예시)
○ 채용 비위로 합격이 취소된 지 5년이 지나지 않은 사람`,
    education: '학력무관',
    headcount: (posting.id % 4) + 1,
    fields: ['정보통신'],
    substitute: false,
  }
}

const expired = (expiresAt) => !!expiresAt && expiresAt < todayText()

const view = ({ owner: _owner, snapshot: _snapshot, ...row }) => ({
  ...row,
  postingId: null,
  expired: expired(row.expiresAt),
})

/** 등록 공고와 실시간 공고를 저장한 때 최신순으로 합친다. 같은 초면 실시간 공고가 먼저다(서버와 같다). */
function merged(owner) {
  const live = liveScraps
    .filter((s) => s.owner === owner)
    .reverse()
    .map(view)
  const posted = savedScrapViews(owner).map((s) => ({ ...s, livePostingId: null }))
  return [...live, ...posted].sort((a, b) => b.savedAt.localeCompare(a.savedAt))
}

/**
 * 맞는 요청이 없으면 null. 맞으면 { status, data }.
 * @param {{ method: string, url: string, params?: object, body: object, loggedIn: boolean, userId?: number }} req
 */
export function handleLivePostingRequest({ method, url, params = {}, body, loggedIn, userId }) {
  const owner = loggedIn ? (userId ?? 'mock-user') : null
  const mineOf = (livePostingId) =>
    liveScraps.find((s) => s.owner === owner && s.livePostingId === livePostingId)

  if (method === 'get' && url === '/postings/live') {
    const content = livePostings(params.keyword).map((p) => ({ ...p, scrapped: !!mineOf(p.id) }))
    return { status: 200, data: { content, fetchedAt: nowText(), stale: false } }
  }

  const detail = url.match(/^\/postings\/live\/(\d+)$/)
  if (method === 'get' && detail) {
    const id = Number(detail[1])
    const mine = mineOf(id)
    const listed = find(id)
    if (!listed && !mine) return notListed()
    return {
      status: 200,
      data: {
        ...(listed ? detailOf(listed) : mine.snapshot),
        scrapped: !!mine,
        scrapId: mine?.id ?? null,
        fromSavedCopy: !listed,
        fetchedAt: listed ? nowText() : mine.savedAt,
        stale: false,
      },
    }
  }

  if (method === 'get' && url === '/saved-postings') {
    if (!owner) return unauthorized()
    const page = Number(params.page ?? 0)
    const size = Number(params.size ?? 20)
    if (!Number.isInteger(page) || page < 0 || !Number.isInteger(size) || size < 1 || size > 50)
      return error(400, 'INVALID_PAGE', '페이지를 확인해 주세요.')
    const rows = merged(owner)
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

  const match = url.match(/^\/live-scraps(?:\/(\d+))?$/)
  if (!match) return null
  if (!owner) return unauthorized()

  if (method === 'post' && !match[1]) {
    const errors = validateScrap({ reason: body.reason, note: body.note })
    if (errors.length)
      return error(400, 'VALIDATION_FAILED', '입력한 내용을 확인해 주세요.', errors)
    const posting = find(Number(body.livePostingId))
    if (!posting) return notListed()
    if (mineOf(posting.id)) return error(409, 'SCRAP_ALREADY_EXISTS', '이미 저장한 공고예요.')
    const row = {
      id: nextId++,
      owner,
      livePostingId: posting.id,
      title: posting.title,
      company: posting.institution,
      expiresAt: posting.endDate,
      snapshot: detailOf(posting),
      reason: body.reason.trim(),
      note: body.note?.trim() || null,
      savedAt: nowText(),
    }
    liveScraps.push(row)
    const scheduleAdded = addLiveDeadlineSchedule(userId, {
      livePostingId: posting.id,
      title: scrapDeadlineTitle(posting.institution, posting.title),
      date: posting.endDate,
      today: todayText(),
    })
    return { status: 201, data: { ...view(row), scheduleAdded } }
  }

  const index = liveScraps.findIndex((s) => s.id === Number(match[1]) && s.owner === owner)
  if (method === 'patch' && match[1]) {
    if (index < 0) return scrapNotFound()
    const errors = validateScrap(body)
    if (errors.length)
      return error(400, 'VALIDATION_FAILED', '입력한 내용을 확인해 주세요.', errors)
    liveScraps[index].reason = body.reason.trim()
    liveScraps[index].note = body.note?.trim() || null
    return { status: 200, data: view(liveScraps[index]) }
  }
  if (method === 'delete' && match[1]) {
    if (index < 0) return scrapNotFound()
    const [removed] = liveScraps.splice(index, 1)
    removeLiveDeadlineSchedule(userId, removed.livePostingId)
    return { status: 204, data: null }
  }
  return null
}
