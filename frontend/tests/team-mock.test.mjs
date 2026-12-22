import assert from 'node:assert/strict'
import test from 'node:test'
import { createTeamStore } from '../src/api/mock/teamStore.js'
import { isTeamBody } from '../src/api/teamRules.ts'

// 팀 mock 이 서버(TeamService·FeedbackService)와 같은 규칙으로 답하는지 본다.
// 사용자: 2(나, 주인) · 12(같은 팀원) · 13(다른 팀) · 14(팀 없음) · 9·11(시작 데이터의 팀원) · 8(탈퇴)
const ME = 2
const MATE = 12
const OTHER_TEAM = 13
const NO_TEAM = 14

const users = {
  2: { nickname: '나', active: true },
  8: { nickname: '탈퇴한 사용자', active: false },
  9: { nickname: '다른사용자', active: true },
  11: { nickname: '또다른사용자', active: true },
  12: { nickname: '팀원', active: true },
  13: { nickname: '다른 팀 사람', active: true },
  14: { nickname: '팀 없는 사람', active: true },
}
for (let id = 21; id <= 30; id++) users[id] = { nickname: `채움${id}`, active: true }

function makeStore() {
  // 경험 5·6 은 2번의 것, 7 은 12번의 것, 101 은 9번의 것(시작 데이터가 공유해 둔 기록)
  const experiences = {
    5: {
      id: 5,
      ownerId: ME,
      doneDate: '2026-11-28',
      type: 'PROJECT',
      task: '내 기록 5',
      competencies: [{ competencyId: 1, name: 'REST API 설계', level: 2 }],
    },
    6: {
      id: 6,
      ownerId: ME,
      doneDate: '2026-11-25',
      type: 'CLASS',
      task: '내 기록 6',
      competencies: [],
    },
    7: {
      id: 7,
      ownerId: MATE,
      doneDate: '2026-11-20',
      type: 'SELF',
      task: '팀원 기록 7',
      competencies: [],
    },
    101: {
      id: 101,
      ownerId: 9,
      doneDate: '2026-11-30',
      type: 'PROJECT',
      task: '시작 데이터 기록',
      competencies: [],
    },
  }
  let tick = 0
  const store = createTeamStore({
    lookupExperience: (id) => experiences[id] ?? null,
    users,
    now: () => `2026-12-05T10:00:${String(tick++).padStart(2, '0')}`,
    newCode: (() => {
      let n = 0
      return () => `ABCDEFG${(n++ % 8) + 2}`
    })(),
  })
  const call = (userId, method, url, body = {}, params = {}) =>
    store.handle({ method, url, body, params, userId })
  return { store, call, experiences }
}

/** 나(2)가 팀을 만들고 12 가 합류한 상태. 초대 코드를 함께 돌려준다. */
function teamOfMeAndMate() {
  const ctx = makeStore()
  const created = ctx.call(ME, 'post', '/teams', { name: '스터디' })
  assert.equal(created.status, 201)
  const joined = ctx.call(MATE, 'post', '/teams/join', { inviteCode: created.data.inviteCode })
  assert.equal(joined.status, 200)
  return { ...ctx, code: created.data.inviteCode }
}

const codeOf = (r) => r.data.code

test('팀 관련이 아닌 요청은 null 이라 다른 mock 이 받는다', () => {
  const { call } = makeStore()
  assert.equal(call(ME, 'get', '/experiences/5'), null)
  assert.equal(call(ME, 'get', '/posts'), null)
  assert.equal(call(ME, 'patch', '/teams/me'), null)
})

test('로그인 전에는 401', () => {
  const { call } = makeStore()
  for (const [method, url] of [
    ['get', '/teams/me'],
    ['post', '/teams'],
    ['get', '/experiences/5/feedbacks'],
    ['delete', '/feedbacks/1'],
  ]) {
    const r = call(null, method, url)
    assert.equal(r.status, 401, `${method} ${url}`)
    assert.equal(codeOf(r), 'UNAUTHORIZED')
  }
})

test('팀이 없으면 내 팀은 200 빈 본문, 만들면 첫 팀원이 된다', () => {
  const { call } = makeStore()
  const none = call(ME, 'get', '/teams/me')
  assert.equal(none.status, 200)
  assert.equal(none.data, '')
  assert.equal(isTeamBody(none.data), false)
  const created = call(ME, 'post', '/teams', { name: '  백엔드 스터디  ' })
  assert.equal(created.status, 201)
  assert.equal(created.data.name, '백엔드 스터디')
  assert.match(created.data.inviteCode, /^[A-HJ-NP-Z2-9]{8}$/)
  assert.equal(created.data.memberCount, 1)
  assert.deepEqual(created.data.members, [{ id: ME, nickname: '나', me: true }])
  assert.equal(call(ME, 'get', '/teams/me').status, 200)
})

test('팀 이름은 1~30자, 아니면 400 VALIDATION_FAILED(fieldErrors)', () => {
  const { call } = makeStore()
  for (const bad of ['', '   ', '가'.repeat(31)]) {
    const r = call(ME, 'post', '/teams', { name: bad })
    assert.equal(r.status, 400)
    assert.equal(codeOf(r), 'VALIDATION_FAILED')
    assert.equal(r.data.fieldErrors[0].field, 'name')
  }
  assert.equal(call(ME, 'post', '/teams', {}).status, 400)
  assert.equal(call(ME, 'post', '/teams', { name: '가'.repeat(30) }).status, 201)
})

test('한 사람은 한 팀: 두 번째 만들기·합류는 409 ALREADY_IN_TEAM, 없는 코드를 넣어도 409', () => {
  const { call, code } = teamOfMeAndMate()
  assert.equal(codeOf(call(ME, 'post', '/teams', { name: '또' })), 'ALREADY_IN_TEAM')
  assert.equal(codeOf(call(ME, 'post', '/teams/join', { inviteCode: code })), 'ALREADY_IN_TEAM')
  const r = call(ME, 'post', '/teams/join', { inviteCode: 'ZZZZZZZZ' })
  assert.equal(r.status, 409)
  assert.equal(codeOf(r), 'ALREADY_IN_TEAM')
})

test('합류: 소문자 코드 허용, 없는 코드 404, 형식이 틀리면 400, 정원이 차면 409 TEAM_FULL', () => {
  const { call } = makeStore()
  const ok = call(NO_TEAM, 'post', '/teams/join', { inviteCode: 'testteam' }) // 시작 데이터의 가짜 코드
  assert.equal(ok.status, 200)
  assert.equal(ok.data.memberCount, 3) // 9·11 + 나
  assert.equal(ok.data.members.at(-1).me, true)

  const other = makeStore().call
  const missing = other(NO_TEAM, 'post', '/teams/join', { inviteCode: 'ZZZZZZZZ' })
  assert.equal(missing.status, 404)
  assert.equal(codeOf(missing), 'INVITE_CODE_NOT_FOUND')
  for (const bad of ['ABC', 'ABCDEFGHJ', 'ABCDEFG0', 'ABCDEFGO', 'ABCDEFG1', 'ABCDEFGI', '']) {
    const r = other(NO_TEAM, 'post', '/teams/join', { inviteCode: bad })
    assert.equal(r.status, 400, bad)
    assert.equal(r.data.fieldErrors[0].field, 'inviteCode')
  }
  assert.equal(other(NO_TEAM, 'post', '/teams/join', {}).status, 400)

  const fresh = makeStore().call
  const full = fresh(NO_TEAM, 'post', '/teams/join', { inviteCode: 'FULLTEAM' }) // 10명이 찬 시작 데이터 팀
  assert.equal(full.status, 409)
  assert.equal(codeOf(full), 'TEAM_FULL')
  assert.equal(fresh(21, 'delete', '/teams/me/membership').status, 204)
  assert.equal(fresh(NO_TEAM, 'post', '/teams/join', { inviteCode: 'FULLTEAM' }).status, 200)
})

test('공유: 내 경험만, 중복 409 ALREADY_SHARED, 팀 없음 404 NOT_IN_TEAM, 끄기는 두 번 해도 204', () => {
  const { call } = teamOfMeAndMate()
  const shared = call(ME, 'post', '/teams/me/shares', { experienceId: 5 })
  assert.equal(shared.status, 201)
  assert.deepEqual(shared.data, { experienceId: 5, shared: true })
  assert.equal(codeOf(call(ME, 'post', '/teams/me/shares', { experienceId: 5 })), 'ALREADY_SHARED')
  assert.equal(
    codeOf(call(ME, 'post', '/teams/me/shares', { experienceId: 7 })),
    'EXPERIENCE_NOT_FOUND',
  ) // 남의 경험
  assert.equal(
    codeOf(call(ME, 'post', '/teams/me/shares', { experienceId: 999 })),
    'EXPERIENCE_NOT_FOUND',
  )
  assert.equal(call(ME, 'post', '/teams/me/shares', {}).status, 400)
  assert.equal(call(ME, 'post', '/teams/me/shares', { experienceId: 0 }).status, 400)
  assert.equal(
    codeOf(call(NO_TEAM, 'post', '/teams/me/shares', { experienceId: 5 })),
    'NOT_IN_TEAM',
  )

  assert.equal(call(ME, 'delete', '/teams/me/shares/5').status, 204)
  assert.equal(call(ME, 'delete', '/teams/me/shares/5').status, 204)
  assert.equal(call(ME, 'delete', '/teams/me/shares/7').status, 404)
  assert.equal(call(NO_TEAM, 'delete', '/teams/me/shares/5').status, 404) // 남의 경험
})

test('공유 목록은 팀원만 보고 체크아웃·결과물 링크 칸이 없으며 최근 공유 순이다', () => {
  const { call } = teamOfMeAndMate()
  call(ME, 'post', '/teams/me/shares', { experienceId: 5 })
  call(MATE, 'post', '/teams/me/shares', { experienceId: 7 })
  call(ME, 'post', '/teams/me/shares', { experienceId: 6 })
  const list = call(MATE, 'get', '/teams/me/shares')
  assert.equal(list.status, 200)
  assert.deepEqual(
    list.data.content.map((s) => s.experienceId),
    [6, 7, 5],
  )
  assert.deepEqual(
    list.data.content.map((s) => s.mine),
    [false, true, false],
  )
  assert.equal(list.data.totalElements, 3)
  for (const item of list.data.content) {
    assert.deepEqual(Object.keys(item).sort(), [
      'competencies',
      'doneDate',
      'experienceId',
      'feedbackCount',
      'mine',
      'owner',
      'task',
      'type',
    ])
  }
  assert.equal(
    call(MATE, 'get', '/teams/me/shares', {}, { page: 1, size: 2 }).data.content.length,
    1,
  )
  assert.equal(call(MATE, 'get', '/teams/me/shares', {}, { size: 51 }).status, 400)
  assert.equal(codeOf(call(NO_TEAM, 'get', '/teams/me/shares')), 'NOT_IN_TEAM')
})

test('피드백 쓰기: 팀원은 201, 내 기록 403 OWN_EXPERIENCE, 다른 팀·팀 없음·공유 안 됨은 404, 글은 1~500자', () => {
  const { call } = teamOfMeAndMate()
  call(ME, 'post', '/teams/me/shares', { experienceId: 5 })
  call(OTHER_TEAM, 'post', '/teams', { name: '다른 팀' })

  const created = call(MATE, 'post', '/experiences/5/feedbacks', {
    body: '  테스트 범위가 궁금해요.  ',
  })
  assert.equal(created.status, 201)
  assert.equal(created.data.body, '테스트 범위가 궁금해요.')
  assert.equal(created.data.adopted, false)
  assert.equal(created.data.mine, true)
  assert.deepEqual(created.data.author, {
    id: MATE,
    nickname: '팀원',
    withdrawn: false,
    left: false,
  })

  const own = call(ME, 'post', '/experiences/5/feedbacks', { body: '내 기록' })
  assert.equal(own.status, 403)
  assert.equal(codeOf(own), 'OWN_EXPERIENCE')
  assert.equal(
    call(ME, 'post', '/experiences/6/feedbacks', { body: '공유 안 한 내 기록' }).status,
    403,
  )
  for (const [who, expId] of [
    [OTHER_TEAM, 5],
    [NO_TEAM, 5],
    [MATE, 6],
    [MATE, 999],
  ]) {
    const r = call(who, 'post', `/experiences/${expId}/feedbacks`, { body: '못 씀' })
    assert.equal(r.status, 404, `${who} → ${expId}`)
    assert.equal(codeOf(r), 'EXPERIENCE_NOT_FOUND')
  }
  for (const bad of ['', '   ', '가'.repeat(501)]) {
    const r = call(MATE, 'post', '/experiences/5/feedbacks', { body: bad })
    assert.equal(r.status, 400)
    assert.equal(r.data.fieldErrors[0].field, 'body')
  }
  assert.equal(
    call(MATE, 'post', '/experiences/5/feedbacks', { body: '가'.repeat(500) }).status,
    201,
  )
})

test('피드백 읽기: 주인·같은 팀원만, shared 는 지금 내 팀에 공유 중인지, 공유를 끄면 팀원은 404 주인은 계속 본다', () => {
  const { call } = teamOfMeAndMate()
  call(ME, 'post', '/teams/me/shares', { experienceId: 5 })
  call(MATE, 'post', '/experiences/5/feedbacks', { body: '하나' })
  call(OTHER_TEAM, 'post', '/teams', { name: '다른 팀' })

  for (const who of [ME, MATE]) {
    const r = call(who, 'get', '/experiences/5/feedbacks')
    assert.equal(r.status, 200)
    assert.equal(r.data.shared, true)
    assert.equal(r.data.items.length, 1)
  }
  assert.equal(call(MATE, 'get', '/experiences/5/feedbacks').data.items[0].mine, true)
  assert.equal(call(ME, 'get', '/experiences/5/feedbacks').data.items[0].mine, false)
  assert.equal(codeOf(call(OTHER_TEAM, 'get', '/experiences/5/feedbacks')), 'EXPERIENCE_NOT_FOUND')
  assert.equal(call(NO_TEAM, 'get', '/experiences/5/feedbacks').status, 404)
  assert.equal(call(MATE, 'get', '/experiences/999/feedbacks').status, 404)

  call(ME, 'delete', '/teams/me/shares/5')
  assert.equal(call(MATE, 'get', '/experiences/5/feedbacks').status, 404)
  assert.equal(call(MATE, 'post', '/experiences/5/feedbacks', { body: '끈 뒤' }).status, 404)
  const owner = call(ME, 'get', '/experiences/5/feedbacks')
  assert.equal(owner.data.shared, false)
  assert.equal(owner.data.items.length, 1)
})

test('팀을 나가면 공유 경험의 읽기·쓰기가 바로 막히고 내가 쓴 피드백은 남는다', () => {
  const { call } = teamOfMeAndMate()
  call(ME, 'post', '/teams/me/shares', { experienceId: 5 })
  call(MATE, 'post', '/experiences/5/feedbacks', { body: '나가기 전' })
  assert.equal(call(MATE, 'delete', '/teams/me/membership').status, 204)
  assert.equal(call(MATE, 'get', '/experiences/5/feedbacks').status, 404)
  assert.equal(call(MATE, 'post', '/experiences/5/feedbacks', { body: '나간 뒤' }).status, 404)
  const gone = call(MATE, 'get', '/teams/me')
  assert.equal(gone.status, 200)
  assert.equal(isTeamBody(gone.data), false)
  assert.equal(codeOf(call(MATE, 'get', '/teams/me/shares')), 'NOT_IN_TEAM') // 다른 팀 API 는 그대로 404
  assert.equal(call(MATE, 'delete', '/teams/me/membership').status, 204) // 이미 팀이 없어도 204
  assert.equal(call(ME, 'get', '/experiences/5/feedbacks').data.items.length, 1)
})

test('팀을 나간 작성자의 피드백은 left 가 true 이고, 그 팀 기준이라 다른 팀에 가도 그대로다', () => {
  const { call } = teamOfMeAndMate()
  call(ME, 'post', '/teams/me/shares', { experienceId: 5 })
  const fromMate = call(MATE, 'post', '/experiences/5/feedbacks', { body: '나갈 사람' }).data
  assert.equal(fromMate.author.left, false)
  assert.equal(call(ME, 'get', '/experiences/5/feedbacks').data.items[0].author.left, false)

  call(MATE, 'delete', '/teams/me/membership')
  const afterLeave = call(ME, 'get', '/experiences/5/feedbacks').data.items[0]
  assert.equal(afterLeave.author.left, true)
  assert.equal(afterLeave.author.withdrawn, false)
  assert.equal(afterLeave.author.nickname, '팀원') // 이름은 그대로(탈퇴가 아니다)

  // 나간 사람이 다른 팀을 만들어도 이 피드백의 팀은 처음 팀이라 계속 left
  call(MATE, 'post', '/teams', { name: '다른 팀' })
  assert.equal(call(ME, 'get', '/experiences/5/feedbacks').data.items[0].author.left, true)
  // 채택한 응답에도 같은 값
  assert.equal(call(ME, 'post', `/feedbacks/${fromMate.id}/adoption`).data.author.left, true)
})

test('나가면 내 공유는 취소되고, 마지막 팀원이 나가면 팀·공유·피드백이 지워진다', () => {
  const { call, code } = teamOfMeAndMate()
  call(ME, 'post', '/teams/me/shares', { experienceId: 5 })
  call(MATE, 'post', '/teams/me/shares', { experienceId: 7 })
  call(MATE, 'post', '/experiences/5/feedbacks', { body: '피드백' })
  call(ME, 'delete', '/teams/me/membership')
  const left = call(MATE, 'get', '/teams/me/shares')
  assert.deepEqual(
    left.data.content.map((s) => s.experienceId),
    [7],
  ) // 내(2) 공유 5 는 취소, 팀원 것은 그대로

  call(MATE, 'delete', '/teams/me/membership') // 마지막 팀원
  assert.equal(call(NO_TEAM, 'post', '/teams/join', { inviteCode: code }).status, 404) // 팀이 지워져 코드가 없다
  assert.equal(call(ME, 'post', '/teams', { name: '새 출발' }).status, 201)
})

test('피드백 삭제: 쓴 사람 204, 보이는 사람은 403 NOT_AUTHOR, 안 보이는 사람은 404 FEEDBACK_NOT_FOUND', () => {
  const { call } = teamOfMeAndMate()
  call(ME, 'post', '/teams/me/shares', { experienceId: 5 })
  call(OTHER_TEAM, 'post', '/teams', { name: '다른 팀' })
  const id = call(MATE, 'post', '/experiences/5/feedbacks', { body: '지울 피드백' }).data.id

  const byOwner = call(ME, 'delete', `/feedbacks/${id}`)
  assert.equal(byOwner.status, 403)
  assert.equal(codeOf(byOwner), 'NOT_AUTHOR')
  const outsider = call(OTHER_TEAM, 'delete', `/feedbacks/${id}`)
  assert.equal(outsider.status, 404)
  assert.equal(codeOf(outsider), 'FEEDBACK_NOT_FOUND')
  assert.equal(call(NO_TEAM, 'delete', `/feedbacks/${id}`).status, 404)
  assert.equal(call(MATE, 'delete', '/feedbacks/99999').status, 404)

  assert.equal(call(MATE, 'delete', `/feedbacks/${id}`).status, 204)
  assert.equal(call(ME, 'get', '/experiences/5/feedbacks').data.items.length, 0)
})

test('피드백 수정(12/21): 쓴 사람 200·수정 시각, 보이는 사람 403, 안 보이는 사람 404, 채택된 것 409, 공유가 꺼지면 404', () => {
  const { call } = teamOfMeAndMate()
  call(ME, 'post', '/teams/me/shares', { experienceId: 5 })
  call(OTHER_TEAM, 'post', '/teams', { name: '다른 팀' })
  const id = call(MATE, 'post', '/experiences/5/feedbacks', { body: '고칠 피드백' }).data.id
  const edit = (user, body) => call(user, 'patch', `/feedbacks/${id}`, { body })

  assert.equal(codeOf(edit(ME, '주인이 고침')), 'NOT_AUTHOR')
  assert.equal(codeOf(edit(OTHER_TEAM, '남이 고침')), 'FEEDBACK_NOT_FOUND')
  assert.equal(edit(MATE, '   ').status, 400)
  const same = edit(MATE, ' 고칠 피드백 ')
  assert.equal(same.status, 200)
  assert.equal(same.data.updatedAt, null) // 글이 그대로면 고친 것이 아니다
  const changed = edit(MATE, ' 고친 피드백 ')
  assert.equal(changed.status, 200)
  assert.equal(changed.data.body, '고친 피드백')
  assert.ok(changed.data.updatedAt)
  assert.equal(call(ME, 'get', '/experiences/5/feedbacks').data.items[0].body, '고친 피드백')

  call(ME, 'post', `/feedbacks/${id}/adoption`)
  const adopted = edit(MATE, '채택 뒤 고침')
  assert.equal(adopted.status, 409)
  assert.equal(codeOf(adopted), 'FEEDBACK_ADOPTED')
  call(ME, 'delete', `/feedbacks/${id}/adoption`)
  call(ME, 'delete', '/teams/me/shares/5')
  assert.equal(codeOf(edit(MATE, '공유 끈 뒤 고침')), 'FEEDBACK_NOT_FOUND')
})

test('채택은 기록 주인만: 팀원은 403 NOT_OWNER, 밖은 404, 두 번 채택해도 200, 취소는 두 번 해도 204', () => {
  const { call } = teamOfMeAndMate()
  call(ME, 'post', '/teams/me/shares', { experienceId: 5 })
  call(OTHER_TEAM, 'post', '/teams', { name: '다른 팀' })
  const id = call(MATE, 'post', '/experiences/5/feedbacks', { body: '채택할 피드백' }).data.id

  const byMate = call(MATE, 'post', `/feedbacks/${id}/adoption`)
  assert.equal(byMate.status, 403)
  assert.equal(codeOf(byMate), 'NOT_OWNER')
  assert.equal(call(OTHER_TEAM, 'post', `/feedbacks/${id}/adoption`).status, 404)
  assert.equal(call(ME, 'post', '/feedbacks/99999/adoption').status, 404)

  const adopted = call(ME, 'post', `/feedbacks/${id}/adoption`)
  assert.equal(adopted.status, 200)
  assert.equal(adopted.data.adopted, true)
  assert.equal(call(ME, 'post', `/feedbacks/${id}/adoption`).status, 200)
  assert.equal(call(MATE, 'get', '/experiences/5/feedbacks').data.items[0].adopted, true)

  assert.equal(codeOf(call(MATE, 'delete', `/feedbacks/${id}/adoption`)), 'NOT_OWNER')
  assert.equal(call(ME, 'delete', `/feedbacks/${id}/adoption`).status, 204)
  assert.equal(call(ME, 'delete', `/feedbacks/${id}/adoption`).status, 204)
  assert.equal(call(ME, 'get', '/experiences/5/feedbacks').data.items[0].adopted, false)
})

test('채택한 피드백은 공유를 꺼도 주인에게 남는다', () => {
  const { call } = teamOfMeAndMate()
  call(ME, 'post', '/teams/me/shares', { experienceId: 5 })
  const id = call(MATE, 'post', '/experiences/5/feedbacks', { body: '채택' }).data.id
  call(ME, 'post', `/feedbacks/${id}/adoption`)
  call(ME, 'delete', '/teams/me/shares/5')
  const owner = call(ME, 'get', '/experiences/5/feedbacks')
  assert.equal(owner.data.shared, false)
  assert.equal(owner.data.items[0].adopted, true)
})

test('시작 데이터에는 팀원이 아닌 작성자 하나가 없다(test 용 makeStore). 팀원인 작성자는 left 가 false 다', () => {
  const { call } = makeStore()
  call(NO_TEAM, 'post', '/teams/join', { inviteCode: 'TESTTEAM' })
  const items = call(NO_TEAM, 'get', '/experiences/101/feedbacks').data.items
  assert.ok(items.length > 0)
  assert.ok(items.every((item) => item.author.left === false))
})

test('시작 데이터: 탈퇴한 작성자는 id 없이 "탈퇴한 사용자"로 보인다', () => {
  const { call } = makeStore()
  call(NO_TEAM, 'post', '/teams/join', { inviteCode: 'TESTTEAM' })
  const r = call(NO_TEAM, 'get', '/experiences/101/feedbacks') // 팀이 공유해 둔 9번 사용자의 기록
  assert.equal(r.status, 200)
  const withdrawn = r.data.items.find((item) => item.author.withdrawn)
  assert.deepEqual(withdrawn.author, {
    id: null,
    nickname: '탈퇴한 사용자',
    withdrawn: true,
    left: false,
  })
  assert.equal(withdrawn.mine, false)
  // 팀원 목록에는 탈퇴한 사용자가 없다
  assert.equal(
    call(NO_TEAM, 'get', '/teams/me').data.members.some((m) => m.nickname === '탈퇴한 사용자'),
    false,
  )
})

test('경험이 지워지면 그 공유와 피드백도 사라진다(서버가 경험 삭제 때 함께 지우는 것처럼)', () => {
  const { call, experiences } = teamOfMeAndMate()
  call(ME, 'post', '/teams/me/shares', { experienceId: 5 })
  call(MATE, 'post', '/experiences/5/feedbacks', { body: '지워질 피드백' })
  delete experiences[5]
  assert.equal(call(MATE, 'get', '/teams/me/shares').data.totalElements, 0)
  assert.equal(call(MATE, 'get', '/experiences/5/feedbacks').status, 404)
})

test('시작 피드백은 그 팀에 처음 공유하는 순간 한 번만 달린다(공유 전에는 피드백이 없다)', () => {
  const experiences = {
    5: {
      id: 5,
      ownerId: ME,
      doneDate: '2026-11-28',
      type: 'PROJECT',
      task: '내 기록 5',
      competencies: [],
    },
  }
  const store = createTeamStore({
    lookupExperience: (id) => experiences[id] ?? null,
    users,
    shareSeeds: {
      TESTTEAM: { 5: [{ authorId: 9, body: '시작 피드백', createdAt: '2026-12-03T09:00:00' }] },
    },
  })
  const call = (userId, method, url, body = {}) =>
    store.handle({ method, url, body, params: {}, userId })

  assert.equal(call(ME, 'post', '/teams/join', { inviteCode: 'TESTTEAM' }).status, 200)
  assert.equal(call(ME, 'get', '/experiences/5/feedbacks').data.items.length, 0) // 공유 전
  assert.equal(call(ME, 'post', '/teams/me/shares', { experienceId: 5 }).status, 201)
  assert.equal(call(ME, 'get', '/experiences/5/feedbacks').data.items.length, 1)
  call(ME, 'delete', '/teams/me/shares/5')
  call(ME, 'post', '/teams/me/shares', { experienceId: 5 })
  assert.equal(call(ME, 'get', '/experiences/5/feedbacks').data.items.length, 1) // 다시 켜도 늘지 않는다
})
