// 실시간 공공기관 공고의 상세·관심 저장과, 등록 공고까지 합친 관심 목록의 mock 응답
// (백엔드 LivePostingController·LiveScrapController·SavedPostingController). adapter.js 가 공고 mock 보다 먼저 부른다.
// 긴 글은 화면 확인용 가짜 값이다. 데이터는 메모리에만 있어서 새로고침하면 사라진다.
import { todayText } from '../postings'
import { livePostings, nowText, savedScrapViews } from './postings'
import { addLiveDeadlineSchedule, removeLiveDeadlineSchedule } from './schedules'
import { savedApplicationCopy } from './applications'
import { detailOf, findLive, findLiveScrap, liveScraps } from './liveData'
import { scrapDeadlineTitle } from './scrapDeadlineTitle'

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
  const mineOf = (livePostingId) => findLiveScrap(owner, livePostingId)

  if (method === 'get' && url === '/postings/live') {
    const content = livePostings(params.keyword).map((p) => ({
      ...p,
      scrapped: !!mineOf(p.id),
      scrapId: mineOf(p.id)?.id ?? null,
    }))
    return { status: 200, data: { content, fetchedAt: nowText(), stale: false } }
  }

  const detail = url.match(/^\/postings\/live\/(\d+)$/)
  if (method === 'get' && detail) {
    const id = Number(detail[1])
    const mine = mineOf(id)
    const listed = findLive(id)
    // 목록에서 빠졌으면 관심 저장 사본을, 그것도 없으면 지원 상태를 남길 때의 사본을 보여 준다(서버와 같다).
    const saved = listed ? null : (mine ?? (owner ? savedApplicationCopy(userId, id) : null))
    if (!listed && !saved) return notListed()
    return {
      status: 200,
      data: {
        ...(listed ? detailOf(listed) : saved.snapshot),
        scrapped: !!mine,
        scrapId: mine?.id ?? null,
        fromSavedCopy: !listed,
        fetchedAt: listed ? nowText() : saved.savedAt,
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
    const posting = findLive(Number(body.livePostingId))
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
      reason: '',
      note: null,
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
  if (method === 'delete' && match[1]) {
    if (index < 0) return scrapNotFound()
    const [removed] = liveScraps.splice(index, 1)
    removeLiveDeadlineSchedule(userId, removed.livePostingId)
    return { status: 204, data: null }
  }
  return null
}
