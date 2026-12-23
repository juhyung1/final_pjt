// 저장한 자소서(/cover-letters)의 mock 규칙. 401·404·400·409 와 목록 모양을 CoverLetterService 와 같게 둔다.
const error = (status, code, message) => ({
  status,
  data: { code, message, fields: [], details: [] },
})
const length = (text) => [...text].length

function invalidMessage(questions) {
  if (!Array.isArray(questions) || questions.length < 1 || questions.length > 3)
    return '문항은 1~3개여야 해요.'
  for (const q of questions) {
    if (length(q.question) > 500) return '문항은 500자까지 저장할 수 있어요.'
    if (length(q.text) > 5000) return '글은 문항마다 5000자까지 저장할 수 있어요.'
    if (!(q.limit >= 100 && q.limit <= 2000)) return '글자 수 제한은 100~2000자여야 해요.'
  }
  return ''
}

/**
 * findPosting(postingId) → 공고 상세 또는 null, aiJobs(userId) → 끝난 자소서 AI 작업(최근 것부터),
 * now() → 'YYYY-MM-DDTHH:mm:ss'.
 */
export function createSavedCoverStore({ findPosting, aiJobs, now }) {
  const saved = new Map() // `${userId}:${postingId}` → 저장한 글
  let lastVersion = 0 // 지우고 다시 만들어도 번호가 겹치지 않는다(서버는 시각에서 시작한다)

  function item(posting, rest) {
    return {
      postingId: posting.id,
      title: posting.title,
      company: posting.company,
      expiresAt: posting.expiresAt ?? null,
      expired: posting.expired ?? false,
      ...rest,
    }
  }

  function list(userId) {
    const rows = []
    const seen = new Set()
    for (const cover of saved.values()) {
      const posting = cover.userId === userId ? findPosting(cover.postingId) : null
      if (!posting) continue
      seen.add(cover.postingId)
      rows.push(
        item(posting, {
          status: cover.finished ? 'FINISHED' : 'WRITING',
          questionCount: cover.questions.length,
          writtenCount: cover.questions.filter((q) => q.text.trim() !== '').length,
          aiJobId: null,
          aiFeature: null,
          updatedAt: cover.updatedAt,
        }),
      )
    }
    for (const job of aiJobs(userId)) {
      const posting = seen.has(job.postingId) ? null : findPosting(job.postingId)
      if (!posting) continue
      seen.add(job.postingId)
      rows.push(
        item(posting, {
          status: 'AI_ONLY',
          questionCount: 0,
          writtenCount: 0,
          aiJobId: job.id,
          aiFeature: job.feature,
          updatedAt: job.finishedAt,
        }),
      )
    }
    return rows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  }

  const view = ({ userId: _userId, ...cover }) => cover

  function put(key, userId, postingId, body) {
    const message = invalidMessage(body.questions)
    if (message) return error(400, 'COVER_LETTER_INVALID', message)
    if (body.questions.every((q) => q.question.trim() === '' && q.text.trim() === ''))
      return error(400, 'COVER_LETTER_EMPTY', '문항이나 글을 먼저 입력해 주세요.')
    if (!findPosting(postingId)) return error(404, 'POSTING_NOT_FOUND', '공고를 찾을 수 없어요.')
    const current = saved.get(key)
    if (current && current.version !== body.baseVersion)
      return error(409, 'COVER_LETTER_CONFLICT', '이 공고에 먼저 저장한 자소서가 있어요.')
    const cover = {
      userId,
      postingId,
      questions: body.questions,
      excludedExperienceIds: body.excludedExperienceIds ?? [],
      finished: body.finished === true,
      version: ++lastVersion,
      updatedAt: now(),
    }
    saved.set(key, cover)
    return { status: 200, data: view(cover) }
  }

  /** 맞는 요청이 없으면 null. 맞으면 { status, data }. */
  function handle({ method, url, body, userId }) {
    const match = url.match(/^\/cover-letters(?:\/(\d+))?$/)
    if (!match) return null
    if (userId === null) return error(401, 'UNAUTHORIZED', '로그인이 필요해요.')
    if (match[1] === undefined) return method === 'get' ? { status: 200, data: list(userId) } : null
    const postingId = Number(match[1])
    const key = `${userId}:${postingId}`
    if (method === 'put') return put(key, userId, postingId, body)
    if (method === 'delete') {
      saved.delete(key)
      return { status: 204, data: '' }
    }
    if (method !== 'get') return null
    const cover = saved.get(key)
    return cover
      ? { status: 200, data: view(cover) }
      : error(404, 'COVER_LETTER_NOT_FOUND', '저장한 자소서가 없어요.')
  }

  return { handle }
}
