// JL11 팀 초대·작업 피드백의 mock 서버 규칙 (백엔드 TeamService·FeedbackService 를 그대로 따른다).
// 화면·http 코드를 불러오지 않는 순수 모듈이라 node 테스트(tests/team-mock.test.mjs)가 직접 규칙을 확인한다.
// 데이터는 메모리에만 있고 모두 가짜 값이다. 초대 코드도 가짜(TESTTEAM·FULLTEAM)다.
import {
  FEEDBACK_MAX,
  INVITE_CODE_ALPHABET,
  INVITE_CODE_LENGTH,
  TEAM_CAPACITY,
  TEAM_NAME_MAX,
  WITHDRAWN_NICKNAME,
} from '../teamRules.ts'

const CODE_INPUT = new RegExp(
  `^[${INVITE_CODE_ALPHABET}${INVITE_CODE_ALPHABET.toLowerCase()}]{${INVITE_CODE_LENGTH}}$`,
)

const reply = (status, data = null) => ({ status, data })
const error = (status, code, message, fieldErrors = []) =>
  reply(status, { code, message, fieldErrors, requestId: 'mock' })
const fieldError = (field, reason) =>
  error(400, 'VALIDATION_FAILED', '입력값을 확인해 주세요.', [{ field, reason }])

/**
 * @param {object} options
 * @param {(id: number, viewerId: number) => object|null} options.lookupExperience
 *   경험 한 건 { id, ownerId, doneDate, type, task, competencies }. 없으면 null. 로그인한 사람의 기록은 ownerId 가 viewerId 다.
 * @param {Record<number, {nickname: string, active: boolean}>} options.users 팀원·작성자 표시용
 * @param {() => string} [options.now]
 * @param {() => string} [options.newCode] 새 팀의 초대 코드 (기본은 무작위 가짜 코드)
 * @param {Record<string, Record<number, Array<{authorId: number, body: string, createdAt: string, adopted?: boolean}>>>} [options.shareSeeds]
 *   화면을 눌러 보기 위한 시작 피드백. { 초대 코드: { 경험 id: [피드백] } } — 그 팀에 그 경험을 처음 공유하는 순간 한 번 달린다.
 *   공유하기 전에 피드백이 있으면 서버와 다르므로(공유해야 피드백이 생긴다) 시작 데이터로 미리 넣지 않는다.
 * @param {{ sent(teamId: number, userId: number): boolean, send(team: object, userId: number, fromId: number): void,
 *   find(id: number, userId: number): object|null, remove(id: number): void }} [options.invitations] 초대장(알림) 보관소
 */
export function createTeamStore({
  lookupExperience,
  users,
  now = defaultNow,
  newCode = randomCode,
  shareSeeds = {},
  invitations = noInvitations,
}) {
  let nextTeamId = 1
  let nextFeedbackId = 1
  let seq = 1
  const teams = []
  const members = [] // { teamId, userId }, 합류 순
  const shares = [] // { teamId, experienceId, seq }
  const feedbacks = [] // { id, experienceId, teamId, authorId, body, adopted, createdAt }

  // ---- 시작 데이터 ----
  function seedTeam(name, inviteCode, userIds) {
    const team = { id: nextTeamId++, name, inviteCode }
    teams.push(team)
    for (const userId of userIds) members.push({ teamId: team.id, userId })
    return team
  }
  function seedShare(teamId, experienceId) {
    shares.push({ teamId, experienceId, seq: seq++ })
  }
  function seedFeedback(experienceId, teamId, authorId, body, createdAt, adopted = false) {
    feedbacks.push({
      id: nextFeedbackId++,
      experienceId,
      teamId,
      authorId,
      body,
      adopted,
      createdAt,
    })
  }

  // 합류해 볼 수 있는 팀 하나(TESTTEAM)와 정원이 찬 팀 하나(FULLTEAM)
  const open = seedTeam('(테스트) 백엔드 스터디', 'TESTTEAM', [9, 11])
  seedTeam('(테스트) 가득 찬 팀', 'FULLTEAM', [21, 22, 23, 24, 25, 26, 27, 28, 29, 30])
  seedShare(open.id, 101)
  seedShare(open.id, 102)
  seedFeedback(
    101,
    open.id,
    11,
    '(테스트) 에러 코드를 표로 정리하면 더 잘 보여요.',
    '2026-12-02T10:00:00',
  )
  seedFeedback(101, open.id, 8, '(테스트) 탈퇴한 팀원이 남긴 피드백이에요.', '2026-12-02T11:00:00')

  // 처음 공유하는 순간 한 번만 시작 피드백을 단다(공유를 껐다 켜도 다시 달지 않는다)
  const planted = new Set()
  function plantShareSeeds(teamId, experienceId) {
    const code = teams.find((t) => t.id === teamId)?.inviteCode
    const key = `${code}:${experienceId}`
    const list = shareSeeds[code]?.[experienceId]
    if (!list || planted.has(key)) return
    planted.add(key)
    for (const f of list)
      seedFeedback(experienceId, teamId, f.authorId, f.body, f.createdAt, f.adopted === true)
  }

  // ---- 조회 도우미 ----
  const teamOf = (userId) => members.find((m) => m.userId === userId)?.teamId ?? null
  const nickname = (userId) => users[userId]?.nickname ?? WITHDRAWN_NICKNAME
  const isActive = (userId) => users[userId]?.active === true
  const isShared = (teamId, experienceId) =>
    teamId != null && shares.some((s) => s.teamId === teamId && s.experienceId === experienceId)

  /** 경험이 지워지면(경험 mock) 그 공유·피드백도 사라진다. 서버는 경험 삭제 때 함께 지운다. */
  function prune(viewerId) {
    for (let i = shares.length - 1; i >= 0; i--) {
      if (!lookupExperience(shares[i].experienceId, viewerId)) shares.splice(i, 1)
    }
    for (let i = feedbacks.length - 1; i >= 0; i--) {
      if (!lookupExperience(feedbacks[i].experienceId, viewerId)) feedbacks.splice(i, 1)
    }
  }

  /** left: 서버처럼 "이 피드백의 팀(teamId)에 지금 팀원이 아닌" 활동 회원. 탈퇴한 사용자는 withdrawn 으로만 나타내 false 다. */
  function author(userId, teamId) {
    return isActive(userId)
      ? {
          id: userId,
          nickname: nickname(userId),
          withdrawn: false,
          left: !members.some((m) => m.teamId === teamId && m.userId === userId),
        }
      : { id: null, nickname: WITHDRAWN_NICKNAME, withdrawn: true, left: false }
  }

  const feedbackView = (f, viewerId) => ({
    id: f.id,
    author: author(f.authorId, f.teamId),
    body: f.body,
    adopted: f.adopted,
    createdAt: f.createdAt,
    mine: f.authorId === viewerId,
    updatedAt: f.updatedAt ?? null,
  })

  function teamView(teamId, viewerId) {
    const team = teams.find((t) => t.id === teamId)
    const list = members
      .filter((m) => m.teamId === teamId && isActive(m.userId))
      .map((m) => ({ id: m.userId, nickname: nickname(m.userId), me: m.userId === viewerId }))
    return {
      id: team.id,
      name: team.name,
      inviteCode: team.inviteCode,
      memberCount: list.length,
      members: list,
    }
  }

  const notInTeam = () => error(404, 'NOT_IN_TEAM', '아직 팀이 없어요.')
  const alreadyInTeam = () =>
    error(409, 'ALREADY_IN_TEAM', '이미 팀에 들어 있어요. 한 사람은 한 팀에만 들 수 있어요.')
  const experienceNotFound = () => error(404, 'EXPERIENCE_NOT_FOUND', '경험 기록을 찾을 수 없어요.')
  const feedbackNotFound = () => error(404, 'FEEDBACK_NOT_FOUND', '피드백을 찾을 수 없어요.')

  /** 이 피드백을 볼 수 있는 사람: 경험 주인, 또는 피드백이 쓰인 팀의 지금 팀원이면서 그 경험이 아직 그 팀에 공유 중. */
  function canSee(userId, f) {
    const exp = lookupExperience(f.experienceId, userId)
    if (exp && exp.ownerId === userId) return true
    return teamOf(userId) === f.teamId && isShared(f.teamId, f.experienceId)
  }

  // ---- 팀 ----
  function createTeam(userId, body) {
    const name = typeof body.name === 'string' ? body.name : ''
    if (!name.trim()) return fieldError('name', '팀 이름을 적어 주세요.')
    if ([...name].length > TEAM_NAME_MAX)
      return fieldError('name', '팀 이름은 30자까지 쓸 수 있어요.')
    if (teamOf(userId) != null) return alreadyInTeam()
    let inviteCode = newCode()
    while (teams.some((t) => t.inviteCode === inviteCode)) inviteCode = newCode()
    const team = { id: nextTeamId++, name: name.trim(), inviteCode }
    teams.push(team)
    members.push({ teamId: team.id, userId })
    return reply(201, teamView(team.id, userId))
  }

  function joinTeam(userId, body) {
    const code = typeof body.inviteCode === 'string' ? body.inviteCode : null
    if (code === null || !CODE_INPUT.test(code)) {
      return fieldError('inviteCode', '초대 코드는 영문 대문자와 숫자 8자예요.')
    }
    // 이미 팀이 있으면 코드를 보지 않고 409 (코드를 바꿔 넣어 다른 팀을 찾아내지 못하게)
    if (teamOf(userId) != null) return alreadyInTeam()
    const team = teams.find((t) => t.inviteCode === code.toUpperCase())
    if (!team) return error(404, 'INVITE_CODE_NOT_FOUND', '초대 코드를 찾을 수 없어요.')
    if (members.filter((m) => m.teamId === team.id).length >= TEAM_CAPACITY) {
      return error(409, 'TEAM_FULL', `팀이 가득 찼어요. 한 팀은 ${TEAM_CAPACITY}명까지예요.`)
    }
    members.push({ teamId: team.id, userId })
    return reply(200, teamView(team.id, userId))
  }

  // ---- 팀 초대(12/23): 초대장은 상대의 TEAM_INVITED 알림 한 건이다 ----
  const isFull = (teamId) => members.filter((m) => m.teamId === teamId).length >= TEAM_CAPACITY
  const teamFull = () =>
    error(409, 'TEAM_FULL', `팀이 가득 찼어요. 한 팀은 ${TEAM_CAPACITY}명까지예요.`)

  function invite(userId, targetId) {
    const teamId = teamOf(userId)
    if (teamId == null) return notInTeam()
    if (userId === targetId) return error(409, 'SELF_INVITE', '나 자신은 초대할 수 없어요.')
    if (!isActive(targetId)) return error(404, 'USER_NOT_FOUND', '회원을 찾을 수 없어요.')
    if (teamOf(targetId) != null)
      return error(409, 'INVITEE_IN_TEAM', '이미 팀에 들어 있는 회원이에요.')
    if (isFull(teamId)) return teamFull()
    if (invitations.sent(teamId, targetId)) return error(409, 'ALREADY_INVITED', '이미 초대했어요.')
    invitations.send(
      teams.find((t) => t.id === teamId),
      targetId,
      userId,
    )
    return reply(204)
  }

  const invitationNotFound = () => error(404, 'INVITATION_NOT_FOUND', '초대를 찾을 수 없어요.')

  function acceptInvitation(userId, id) {
    const invitation = invitations.find(id, userId)
    if (!invitation) return invitationNotFound()
    if (teamOf(userId) != null) return alreadyInTeam()
    const team = teams.find((t) => t.id === invitation.teamId)
    if (!team) return error(409, 'INVITATION_EXPIRED', '초대가 끝났어요.')
    if (isFull(team.id)) return teamFull()
    members.push({ teamId: team.id, userId })
    invitations.remove(id)
    return reply(200, teamView(team.id, userId))
  }

  function declineInvitation(userId, id) {
    if (!invitations.find(id, userId)) return invitationNotFound()
    invitations.remove(id)
    return reply(204)
  }

  function myTeam(userId) {
    const teamId = teamOf(userId)
    // 팀이 없으면 서버처럼 200 과 빈 본문이다(다른 팀 API 는 404 NOT_IN_TEAM).
    return reply(200, teamId == null ? '' : teamView(teamId, userId))
  }

  /** 팀을 나간다: 내 공유는 모두 취소, 내가 쓴 피드백은 남음, 마지막 팀원이면 팀·공유·피드백을 지운다. 팀이 없어도 204. */
  function leave(userId) {
    const teamId = teamOf(userId)
    if (teamId == null) return reply(204)
    for (let i = shares.length - 1; i >= 0; i--) {
      const s = shares[i]
      if (s.teamId === teamId && lookupExperience(s.experienceId, userId)?.ownerId === userId)
        shares.splice(i, 1)
    }
    members.splice(
      members.findIndex((m) => m.userId === userId),
      1,
    )
    if (!members.some((m) => m.teamId === teamId)) {
      for (let i = feedbacks.length - 1; i >= 0; i--)
        if (feedbacks[i].teamId === teamId) feedbacks.splice(i, 1)
      for (let i = shares.length - 1; i >= 0; i--)
        if (shares[i].teamId === teamId) shares.splice(i, 1)
      teams.splice(
        teams.findIndex((t) => t.id === teamId),
        1,
      )
    }
    return reply(204)
  }

  // ---- 공유 ----
  function share(userId, body) {
    const experienceId = Number(body.experienceId)
    if (!Number.isInteger(experienceId) || experienceId <= 0) {
      return fieldError('experienceId', '경험 기록을 골라 주세요.')
    }
    const teamId = teamOf(userId)
    if (teamId == null) return notInTeam()
    const exp = lookupExperience(experienceId, userId)
    if (!exp || exp.ownerId !== userId) return experienceNotFound()
    if (isShared(teamId, experienceId))
      return error(409, 'ALREADY_SHARED', '이미 팀에 공유한 기록이에요.')
    shares.push({ teamId, experienceId, seq: seq++ })
    plantShareSeeds(teamId, experienceId)
    return reply(201, { experienceId, shared: true })
  }

  function unshare(userId, experienceId) {
    const exp = lookupExperience(experienceId, userId)
    if (!exp || exp.ownerId !== userId) return experienceNotFound()
    const teamId = teamOf(userId)
    const index = shares.findIndex((s) => s.teamId === teamId && s.experienceId === experienceId)
    if (index >= 0) shares.splice(index, 1)
    return reply(204)
  }

  function listShares(userId, params) {
    const page = Number(params.page ?? 0)
    const size = Number(params.size ?? 20)
    if (!Number.isInteger(page) || !Number.isInteger(size) || page < 0 || size < 1 || size > 50) {
      return error(400, 'INVALID_PAGE', 'page 는 0 이상, size 는 1~50 사이로 주세요.')
    }
    const teamId = teamOf(userId)
    if (teamId == null) return notInTeam()
    const rows = shares.filter((s) => s.teamId === teamId).sort((a, b) => b.seq - a.seq)
    const content = rows.slice(page * size, page * size + size).map((s) => {
      const exp = lookupExperience(s.experienceId, userId)
      return {
        experienceId: exp.id,
        owner: { id: exp.ownerId, nickname: nickname(exp.ownerId) },
        doneDate: exp.doneDate,
        type: exp.type,
        task: exp.task,
        competencies: exp.competencies,
        feedbackCount: feedbacks.filter((f) => f.experienceId === exp.id && f.teamId === teamId)
          .length,
        mine: exp.ownerId === userId,
      }
    })
    return reply(200, { content, page, size, totalElements: rows.length })
  }

  // ---- 피드백 ----
  function listFeedbacks(userId, experienceId) {
    const exp = lookupExperience(experienceId, userId)
    if (!exp) return experienceNotFound()
    const teamId = teamOf(userId)
    const shared = isShared(teamId, experienceId)
    let rows
    if (exp.ownerId === userId) rows = feedbacks.filter((f) => f.experienceId === experienceId)
    else if (shared)
      rows = feedbacks.filter((f) => f.experienceId === experienceId && f.teamId === teamId)
    else return experienceNotFound()
    rows = [...rows].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id - b.id)
    return reply(200, { shared, items: rows.map((f) => feedbackView(f, userId)) })
  }

  function createFeedback(userId, experienceId, body) {
    const text = typeof body.body === 'string' ? body.body : ''
    if (!text.trim()) return fieldError('body', '피드백을 적어 주세요.')
    if ([...text].length > FEEDBACK_MAX)
      return fieldError('body', '피드백은 500자까지 쓸 수 있어요.')
    const exp = lookupExperience(experienceId, userId)
    if (!exp) return experienceNotFound()
    if (exp.ownerId === userId)
      return error(403, 'OWN_EXPERIENCE', '내 기록에는 피드백을 쓸 수 없어요.')
    const teamId = teamOf(userId)
    if (!isShared(teamId, experienceId)) return experienceNotFound()
    const created = {
      id: nextFeedbackId++,
      experienceId,
      teamId,
      authorId: userId,
      body: text.trim(),
      adopted: false,
      createdAt: now(),
    }
    feedbacks.push(created)
    return reply(201, feedbackView(created, userId))
  }

  function deleteFeedback(userId, id) {
    const f = feedbacks.find((item) => item.id === id)
    if (!f) return feedbackNotFound()
    if (f.authorId !== userId) {
      return canSee(userId, f)
        ? error(403, 'NOT_AUTHOR', '작성자만 지울 수 있어요.')
        : feedbackNotFound()
    }
    feedbacks.splice(feedbacks.indexOf(f), 1)
    return reply(204)
  }

  // 서버 FeedbackService.update: 지금 볼 수 있는 내 피드백만, 채택된 것은 409, 글이 그대로면 고친 시각을 남기지 않는다
  function updateFeedback(userId, id, body) {
    const text = typeof body.body === 'string' ? body.body : ''
    if (!text.trim()) return fieldError('body', '피드백을 적어 주세요.')
    if ([...text].length > FEEDBACK_MAX)
      return fieldError('body', '피드백은 500자까지 쓸 수 있어요.')
    const f = feedbacks.find((item) => item.id === id)
    if (!f) return feedbackNotFound()
    const visible = canSee(userId, f)
    if (f.authorId !== userId)
      return visible ? error(403, 'NOT_AUTHOR', '작성자만 고칠 수 있어요.') : feedbackNotFound()
    if (!visible) return feedbackNotFound()
    if (f.adopted) return error(409, 'FEEDBACK_ADOPTED', '채택된 피드백은 고칠 수 없어요.')
    if (f.body !== text.trim()) {
      f.body = text.trim()
      f.updatedAt = now()
    }
    return reply(200, feedbackView(f, userId))
  }

  function setAdoption(userId, id, adopted) {
    const f = feedbacks.find((item) => item.id === id)
    if (!f) return feedbackNotFound()
    const exp = lookupExperience(f.experienceId, userId)
    if (!exp || exp.ownerId !== userId) {
      return canSee(userId, f)
        ? error(403, 'NOT_OWNER', '기록 주인만 채택할 수 있어요.')
        : feedbackNotFound()
    }
    f.adopted = adopted
    return adopted ? reply(200, feedbackView(f, userId)) : reply(204)
  }

  /**
   * 맞는 요청이 없으면 null. 맞으면 { status, data }.
   * @param {{ method: string, url: string, params?: object, body?: object, userId: number|null }} req
   */
  function handle({ method, url, params = {}, body = {}, userId }) {
    const route = matchRoute(method, url)
    if (!route) return null
    if (userId == null) return error(401, 'UNAUTHORIZED', '로그인이 필요해요.')
    prune(userId)
    switch (route.name) {
      case 'createTeam':
        return createTeam(userId, body)
      case 'joinTeam':
        return joinTeam(userId, body)
      case 'invite':
        return invite(userId, route.id)
      case 'acceptInvitation':
        return acceptInvitation(userId, route.id)
      case 'declineInvitation':
        return declineInvitation(userId, route.id)
      case 'myTeam':
        return myTeam(userId)
      case 'leave':
        return leave(userId)
      case 'listShares':
        return listShares(userId, params)
      case 'share':
        return share(userId, body)
      case 'unshare':
        return unshare(userId, route.id)
      case 'listFeedbacks':
        return listFeedbacks(userId, route.id)
      case 'createFeedback':
        return createFeedback(userId, route.id, body)
      case 'updateFeedback':
        return updateFeedback(userId, route.id, body)
      case 'deleteFeedback':
        return deleteFeedback(userId, route.id)
      case 'adopt':
        return setAdoption(userId, route.id, true)
      case 'unadopt':
        return setAdoption(userId, route.id, false)
      default:
        return null
    }
  }

  return { handle }
}

const noInvitations = { sent: () => false, send() {}, find: () => null, remove() {} }

const ROUTES = [
  ['post', /^\/users\/(\d+)\/team-invitation$/, 'invite'],
  ['post', /^\/team-invitations\/(\d+)\/accept$/, 'acceptInvitation'],
  ['delete', /^\/team-invitations\/(\d+)$/, 'declineInvitation'],
  ['post', /^\/teams$/, 'createTeam'],
  ['post', /^\/teams\/join$/, 'joinTeam'],
  ['get', /^\/teams\/me$/, 'myTeam'],
  ['delete', /^\/teams\/me\/membership$/, 'leave'],
  ['get', /^\/teams\/me\/shares$/, 'listShares'],
  ['post', /^\/teams\/me\/shares$/, 'share'],
  ['delete', /^\/teams\/me\/shares\/(\d+)$/, 'unshare'],
  ['get', /^\/experiences\/(\d+)\/feedbacks$/, 'listFeedbacks'],
  ['post', /^\/experiences\/(\d+)\/feedbacks$/, 'createFeedback'],
  ['patch', /^\/feedbacks\/(\d+)$/, 'updateFeedback'],
  ['delete', /^\/feedbacks\/(\d+)$/, 'deleteFeedback'],
  ['post', /^\/feedbacks\/(\d+)\/adoption$/, 'adopt'],
  ['delete', /^\/feedbacks\/(\d+)\/adoption$/, 'unadopt'],
]

function matchRoute(method, url) {
  for (const [m, pattern, name] of ROUTES) {
    const hit = m === method && url.match(pattern)
    if (hit) return { name, id: hit[1] ? Number(hit[1]) : null }
  }
  return null
}

// 서버의 createdAt 처럼 시간대 표시 없는 현지 시각(YYYY-MM-DDTHH:mm:ss). toISOString 은 UTC 라 9시간 어긋난다.
function defaultNow() {
  const d = new Date()
  const two = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`
}

function randomCode() {
  let code = ''
  for (let i = 0; i < INVITE_CODE_LENGTH; i++) {
    code += INVITE_CODE_ALPHABET[Math.floor(Math.random() * INVITE_CODE_ALPHABET.length)]
  }
  return code
}
