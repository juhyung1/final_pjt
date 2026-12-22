// 경험 역량 추천(B1, POST /ai-jobs feature=SKILL_TAG + GET·PATCH /experiences/{id}/skill-tags)의 mock.
// 경험·역량 데이터는 experiences.js 의 peekExperienceData() 값을 받아 쓴다(adapter.js 가 넘긴다). 모두 가짜 값이다.
// 서버(SkillTagService)처럼 가장 최근 작업의 추천만 주고, 한 번 정한 추천은 409, 경험이 고쳐졌으면 stale 이다.

const COUNT = 3
let nextSuggestionId = 1
const suggestionsByJob = new Map() // 작업 id → { experienceId, revision, items[] }

function error(status, code, message) {
  return { status, data: { code, message, fieldErrors: [], requestId: 'mock' } }
}

const notFound = () => error(404, 'EXPERIENCE_NOT_FOUND', '경험 기록을 찾을 수 없어요.')

/** POST /ai-jobs 접수 전 검사. 문제가 없으면 null. */
export function checkSkillTagRequest(experienceId, { experiences }, experienceText) {
  if (experienceId == null && experienceText != null) {
    const text = String(experienceText).trim()
    if (text === '')
      return error(
        400,
        'EXPERIENCE_TEXT_REQUIRED',
        '추천받을 경험 내용(experienceText)을 입력해 주세요.',
      )
    return text.length > 3000
      ? error(400, 'EXPERIENCE_TEXT_TOO_LONG', '경험 내용은 3000자까지 보낼 수 있어요.')
      : null
  }
  if (experienceId == null)
    return error(400, 'EXPERIENCE_REQUIRED', '역량을 추천받을 경험(experienceId)을 골라 주세요.')
  return experiences.some((e) => e.id === Number(experienceId)) ? null : notFound()
}

/** 작업을 접수할 때 이 작업의 추천 PENDING 3개를 함께 만들어 둔다(이미 붙인 역량은 빼고, 글에 이름이 나온 역량 먼저). */
export function registerSkillTagJob(jobId, experienceId, { experiences, competencies }) {
  const experience = experiences.find((e) => e.id === Number(experienceId))
  if (!experience || suggestionsByJob.has(jobId)) return
  const text = experience.task.toLowerCase()
  const free = competencies.filter(
    (c) => !experience.competencies.some((t) => t.competencyId === c.id),
  )
  const matched = free.filter((c) => text.includes(c.displayName.toLowerCase()))
  const picked = [...matched, ...free.filter((c) => !matched.includes(c))].slice(0, COUNT)
  suggestionsByJob.set(jobId, {
    experienceId: experience.id,
    revision: experience.revision,
    items: picked.map((c, index) => ({
      id: nextSuggestionId++,
      competencyId: c.id,
      competencyName: c.displayName,
      suggestedLevel: index === 0 ? 2 : 1,
      reason: `"${experience.title ?? '이 기록'}"에서 ${c.displayName}과 이어지는 일을 했어요. (mock)`,
      rank: index + 1,
      decision: 'PENDING',
      decidedAt: null,
    })),
  })
}

function latest(experienceId) {
  let found = null
  for (const [jobId, entry] of suggestionsByJob) {
    if (entry.experienceId === experienceId && (!found || jobId > found.jobId))
      found = { jobId, ...entry }
  }
  return found
}

/** 맞는 요청이 없으면 null. 맞으면 { status, data }. */
export function handleSkillTagRequest({ method, url, body = {}, loggedIn, data }) {
  const match = url.match(/^\/experiences\/(\d+)\/skill-tags(?:\/(\d+))?$/)
  if (!match) return null
  if (!loggedIn) return error(401, 'UNAUTHORIZED', '로그인이 필요해요.')
  const experience = data.experiences.find((e) => e.id === Number(match[1]))
  if (!experience) return notFound()
  const current = latest(experience.id)

  if (method === 'get' && !match[2]) {
    if (!current)
      return {
        status: 200,
        data: { experienceRevision: experience.revision, jobId: null, stale: false, items: [] },
      }
    return {
      status: 200,
      data: {
        experienceRevision: experience.revision,
        jobId: current.jobId,
        stale: current.revision !== experience.revision,
        items: current.items.map((i) => ({ ...i })),
      },
    }
  }

  if (method === 'patch' && match[2]) {
    if (!['ACCEPTED', 'REJECTED'].includes(body.decision))
      return error(400, 'INVALID_DECISION', 'decision 은 ACCEPTED 또는 REJECTED 여야 해요.')
    if (body.level != null && ![1, 2].includes(body.level))
      return error(400, 'INVALID_LEVEL', 'level 은 1 또는 2 여야 해요.')
    const item = [...suggestionsByJob.values()]
      .filter((e) => e.experienceId === experience.id)
      .flatMap((e) => e.items.map((i) => ({ entry: e, item: i })))
      .find((x) => x.item.id === Number(match[2]))
    if (!item) return error(404, 'SKILL_TAG_SUGGESTION_NOT_FOUND', '역량 추천을 찾을 수 없어요.')
    if (item.item.decision !== 'PENDING')
      return error(409, 'SUGGESTION_ALREADY_DECIDED', '이미 수락하거나 거절한 추천이에요.')
    if (item.entry.revision !== experience.revision)
      return error(
        409,
        'SUGGESTION_STALE',
        '추천을 받은 뒤 경험이 고쳐졌어요. 역량 추천을 다시 받아 주세요.',
      )
    if (body.decision === 'ACCEPTED') {
      const level = body.level ?? item.item.suggestedLevel
      const tag = experience.competencies.find((t) => t.competencyId === item.item.competencyId)
      if (tag) tag.level = level
      else experience.competencies.push({ competencyId: item.item.competencyId, level })
      // 서버처럼 경험 revision 은 올리지 않는다(남은 추천이 낡은 것이 되지 않게).
    }
    item.item.decision = body.decision
    item.item.decidedAt = new Date().toISOString()
    return { status: 200, data: { ...item.item } }
  }
  return null
}

/** 저장 전 글로 받는 추천(experienceText)의 가짜 결과. 서버처럼 추천 행은 만들지 않고 작업 결과로만 준다. */
export function textSkillTagResult(text, { competencies }) {
  const lower = String(text ?? '').toLowerCase()
  const matched = competencies.filter((c) => lower.includes(c.displayName.toLowerCase()))
  const picked = [...matched, ...competencies.filter((c) => !matched.includes(c))].slice(0, COUNT)
  return {
    source: 'TEXT',
    promptVersion: 'skill-tag-v1',
    suggestions: picked.map((c, index) => ({
      competencyId: c.id,
      competencyName: c.displayName,
      level: index === 0 ? 2 : 1,
      reason: `쓰신 글에서 ${c.displayName}과 이어지는 일이 보여요. (mock)`,
    })),
  }
}
