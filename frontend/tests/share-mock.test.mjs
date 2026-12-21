import assert from 'node:assert/strict'
import test from 'node:test'
import { DEMO_TOKENS, createShareStore } from '../src/api/mock/shareStore.js'
import { shareLimitReached } from '../src/api/shareRules.ts'

// 멘토 공유 mock 이 서버(ShareService·SharedViewService)와 같은 규칙으로 답하는지 본다.
// 사용자: 2(주인) · 3(다른 회원). 분석 44(백엔드·프론트엔드 보류), 45(근거가 지워진 분석)

const ME = 2
const OTHER = 3

const users = { 2: { nickname: '공유자닉' }, 3: { nickname: '다른닉' } }

function makeStore({ startAt = '2026-12-05T10:00:00' } = {}) {
  const analyses = {
    44: {
      id: 44,
      status: 'CURRENT',
      periodStart: '2026-11-01',
      periodEnd: '2026-11-14',
      scores: [
        {
          jobRoleId: 1,
          jobRoleName: '백엔드 개발자',
          experienceScore: 72.5,
          preferenceScore: 85,
          quadrant: 'NEXT_CANDIDATE',
          holdReason: null,
          evidenceCount: 4,
        },
        {
          jobRoleId: 2,
          jobRoleName: '프론트엔드 개발자',
          experienceScore: null,
          preferenceScore: null,
          quadrant: null,
          holdReason: 'EXPERIENCE_COUNT_LT_2',
          evidenceCount: 1,
        },
      ],
    },
    45: {
      id: 45,
      status: 'INVALIDATED',
      periodStart: '2026-11-01',
      periodEnd: '2026-11-14',
      scores: [{ jobRoleId: 1, jobRoleName: '백엔드 개발자', evidenceCount: 0 }],
    },
  }
  // 분석은 주인(2)의 것이다
  const experiences = [
    {
      doneDate: '2026-11-02',
      type: 'PROJECT',
      task: '회원 API 만들기',
      outputLink: 'https://example.com/SECRET',
      competencies: [{ name: '서버 프로그램 구현', level: 2, id: 99 }],
    },
  ]
  let clock = startAt
  let n = 0
  const store = createShareStore({
    lookupAnalysis: (id, userId) => (userId === ME || userId === 0 ? (analyses[id] ?? null) : null),
    lookupExperiences: () => experiences,
    users,
    now: () => clock,
    newToken: () => String(++n).padStart(43, 'T'),
  })
  const call = (userId, method, url, body = {}, params = {}) =>
    store.handle({ method, url, body, params, userId })
  const setNow = (value) => {
    clock = value
  }
  return { store, call, analyses, setNow }
}

const body = (extra = {}) => ({ analysisId: 44, jobRoleId: 1, ...extra })

test('만들기는 201 과 43자 토큰·sharePath·만료 시각을 주고, 만료를 비우면 7일이다', () => {
  const { call } = makeStore()
  const res = call(ME, 'post', '/shares', body())
  assert.equal(res.status, 201)
  assert.deepEqual(Object.keys(res.data).sort(), ['expiresAt', 'id', 'sharePath', 'token'])
  assert.match(res.data.token, /^[A-Za-z0-9_-]{43}$/)
  assert.equal(res.data.sharePath, `/shared/${res.data.token}`)
  assert.equal(res.data.expiresAt, '2026-12-12T10:00:00')
  assert.equal(
    call(ME, 'post', '/shares', body({ expiresInDays: 1 })).data.expiresAt,
    '2026-12-06T10:00:00',
  )
  assert.equal(
    call(ME, 'post', '/shares', body({ expiresInDays: 30 })).data.expiresAt,
    '2027-01-04T10:00:00',
  )
})

test('만료 일수가 1·7·30 이 아니면 400 INVALID_EXPIRY 이고 아무것도 만들지 않는다', () => {
  const { call } = makeStore()
  for (const days of [0, 2, 8, 31, -7, 365]) {
    const res = call(ME, 'post', '/shares', body({ expiresInDays: days }))
    assert.equal(res.status, 400)
    assert.equal(res.data.code, 'INVALID_EXPIRY')
  }
  assert.equal(call(ME, 'get', '/shares').data.totalElements, 0)
})

test('필수값이 없으면 400 VALIDATION_FAILED', () => {
  const { call } = makeStore()
  for (const bad of [
    { jobRoleId: 1 },
    { analysisId: 44 },
    { analysisId: 0, jobRoleId: 1 },
    { analysisId: '44', jobRoleId: 1 },
  ]) {
    const res = call(ME, 'post', '/shares', bad)
    assert.equal(res.status, 400)
    assert.equal(res.data.code, 'VALIDATION_FAILED')
    assert.ok(res.data.fieldErrors.length > 0)
  }
})

test('남의 분석·없는 분석은 404 ANALYSIS_NOT_FOUND, 분석에 없는 직무는 404 JOB_ROLE_NOT_FOUND, 근거가 지워진 분석은 409', () => {
  const { call } = makeStore()
  assert.equal(call(OTHER, 'post', '/shares', body()).data.code, 'ANALYSIS_NOT_FOUND')
  assert.equal(
    call(ME, 'post', '/shares', body({ analysisId: 999 })).data.code,
    'ANALYSIS_NOT_FOUND',
  )
  assert.equal(call(ME, 'post', '/shares', body({ jobRoleId: 9 })).data.code, 'JOB_ROLE_NOT_FOUND')
  const invalidated = call(ME, 'post', '/shares', { analysisId: 45, jobRoleId: 1 })
  assert.equal(invalidated.status, 409)
  assert.equal(invalidated.data.code, 'ANALYSIS_INVALIDATED')
  assert.equal(call(ME, 'get', '/shares').data.totalElements, 0)
})

test('열려 있는 공유가 5개면 6번째는 409 SHARE_LIMIT, 회수·만료가 되면 다시 만들 수 있다', () => {
  const { call, setNow } = makeStore()
  const ids = []
  for (let i = 0; i < 5; i++)
    ids.push(call(ME, 'post', '/shares', body({ expiresInDays: i === 4 ? 1 : 7 })).data.id)
  const sixth = call(ME, 'post', '/shares', body())
  assert.equal(sixth.status, 409)
  assert.equal(sixth.data.code, 'SHARE_LIMIT')
  assert.equal(
    call(OTHER, 'post', '/shares', body()).data.code,
    'ANALYSIS_NOT_FOUND',
    '남의 한도와 섞이지 않는다',
  )
  // 하나 회수
  assert.equal(call(ME, 'delete', `/shares/${ids[0]}`).status, 204)
  assert.equal(call(ME, 'post', '/shares', body()).status, 201)
  assert.equal(call(ME, 'post', '/shares', body()).status, 409)
  // 하루짜리가 만료되면 다시 열린다
  setNow('2026-12-06T10:00:01')
  assert.equal(call(ME, 'post', '/shares', body()).status, 201)
})

test('목록: 최근 만든 순, 토큰·분석 id 없음, 상태 OPEN·EXPIRED·REVOKED, 남의 것은 없다', () => {
  const { call, setNow } = makeStore()
  const a = call(
    ME,
    'post',
    '/shares',
    body({ includeExperiences: true, showNickname: true, expiresInDays: 1 }),
  ).data
  setNow('2026-12-05T11:00:00')
  const b = call(ME, 'post', '/shares', { analysisId: 44, jobRoleId: 2 }).data
  setNow('2026-12-05T12:00:00')
  const c = call(ME, 'post', '/shares', body()).data
  call(ME, 'delete', `/shares/${b.id}`)
  setNow('2026-12-06T11:00:00') // a(1일)는 만료
  const list = call(ME, 'get', '/shares')
  assert.equal(list.status, 200)
  assert.deepEqual(
    list.data.content.map((i) => i.id),
    [c.id, b.id, a.id],
  )
  assert.deepEqual(
    list.data.content.map((i) => i.status),
    ['OPEN', 'REVOKED', 'EXPIRED'],
  )
  assert.deepEqual(Object.keys(list.data.content[0]).sort(), [
    'copyable',
    'createdAt',
    'expiresAt',
    'id',
    'includeExperiences',
    'jobRole',
    'lastViewedAt',
    'maskedLink',
    'showNickname',
    'status',
    'viewCount',
  ])
  assert.equal(list.data.content[1].jobRole.name, '프론트엔드 개발자')
  assert.equal(list.data.content[2].includeExperiences, true)
  const text = JSON.stringify(list.data)
  for (const share of [a, b, c]) assert.ok(!text.includes(share.token), '목록에 토큰 원문이 있다')
  assert.ok(!text.includes('analysisId'))
  assert.equal(call(OTHER, 'get', '/shares').data.totalElements, 0)
})

test('열린 개수는 쪽과 상관없는 전체 기준이라 열린 링크가 둘째 쪽에 있어도 한도 판단이 맞다', () => {
  const { call, setNow } = makeStore()
  for (let i = 0; i < 4; i++) assert.equal(call(ME, 'post', '/shares', body()).status, 201)
  // 열린 링크 4개 뒤에 회수된 기록 52건: 만든 순 첫 쪽(50건)에는 열린 링크가 하나도 없다
  for (let i = 0; i < 52; i++) {
    const created = call(ME, 'post', '/shares', body())
    assert.equal(created.status, 201)
    assert.equal(call(ME, 'delete', `/shares/${created.data.id}`).status, 204)
  }
  const first = call(ME, 'get', '/shares', {}, { page: 0, size: 50 }).data
  assert.equal(first.content.length, 50)
  assert.ok(first.content.every((item) => item.status !== 'OPEN'))
  assert.equal(first.openCount, 4, '쪽 내용은 0개지만 전체로는 4개다')
  assert.equal(first.totalElements, 56)
  const second = call(ME, 'get', '/shares', {}, { page: 1, size: 50 }).data
  assert.equal(second.content.filter((item) => item.status === 'OPEN').length, 4)
  assert.equal(second.openCount, 4)
  assert.equal(call(ME, 'get', '/shares', {}, { page: 0, size: 1 }).data.openCount, 4)
  assert.equal(call(OTHER, 'get', '/shares').data.openCount, 0, '남의 링크는 세지 않는다')

  // 모달은 openCount 로 판단한다: 4개면 만들 수 있고, 5번째를 만들면 막는다
  assert.equal(shareLimitReached(first.openCount), false)
  assert.equal(call(ME, 'post', '/shares', body()).status, 201)
  const probe = call(ME, 'get', '/shares', {}, { page: 0, size: 50 }).data
  assert.equal(probe.openCount, 5)
  assert.equal(shareLimitReached(probe.openCount), true)
  assert.ok(
    probe.content.filter((item) => item.status === 'OPEN').length < 5,
    '쪽 내용으로 세면 5개가 안 되어 한도를 놓친다(수정 전 동작)',
  )
  assert.equal(call(ME, 'post', '/shares', body()).data.code, 'SHARE_LIMIT') // 서버(mock)도 같은 조건으로 막는다

  // 만료되면 열린 개수에서 빠진다
  setNow('2026-12-13T10:00:00')
  assert.equal(call(ME, 'get', '/shares', {}, { page: 0, size: 1 }).data.openCount, 0)
})

test('열린 개수는 목록이 비어도 0 이고 숫자다', () => {
  const { call } = makeStore()
  const empty = call(ME, 'get', '/shares').data
  assert.equal(empty.openCount, 0)
  assert.equal(empty.totalElements, 0)
})

test('목록 쪽 값이 틀리면 400 INVALID_PAGE', () => {
  const { call } = makeStore()
  for (const params of [{ page: -1 }, { size: 0 }, { size: 51 }, { page: 'x' }]) {
    assert.equal(call(ME, 'get', '/shares', {}, params).data.code, 'INVALID_PAGE')
  }
  assert.equal(call(ME, 'get', '/shares', {}, { page: 0, size: 50 }).status, 200)
})

test('회수는 204 이고 바로 404, 되풀이해도 204, 만료된 행은 그대로 두며, 남의 것은 404', () => {
  const { call, setNow } = makeStore()
  const share = call(ME, 'post', '/shares', body()).data
  assert.equal(call(OTHER, 'delete', `/shares/${share.id}`).data.code, 'SHARE_NOT_FOUND')
  assert.equal(
    call(ME, 'get', `/shared/${share.token}`).status,
    200,
    '남이 회수하려다 실패해도 링크는 그대로 열린다',
  )
  assert.equal(call(ME, 'delete', `/shares/${share.id}`).status, 204)
  assert.equal(call(null, 'get', `/shared/${share.token}`).status, 404)
  assert.equal(call(ME, 'delete', `/shares/${share.id}`).status, 204)
  assert.equal(call(ME, 'delete', '/shares/9999').data.code, 'SHARE_NOT_FOUND')
  // 만료된 행: 회수하지 않고 EXPIRED 로 남는다
  const old = call(ME, 'post', '/shares', body({ expiresInDays: 1 })).data
  setNow('2026-12-07T10:00:00')
  assert.equal(call(ME, 'delete', `/shares/${old.id}`).status, 204)
  assert.equal(
    call(ME, 'get', '/shares').data.content.find((i) => i.id === old.id).status,
    'EXPIRED',
  )
})

test('다시 만들기: 옛 링크는 404, 새 링크는 200, 같은 설정이 이어지고, 만료를 다시 고를 수 있다', () => {
  const { call } = makeStore()
  const first = call(
    ME,
    'post',
    '/shares',
    body({ includeExperiences: true, showNickname: true }),
  ).data
  const renewed = call(ME, 'post', `/shares/${first.id}/renew`, { expiresInDays: 30 })
  assert.equal(renewed.status, 201)
  assert.notEqual(renewed.data.token, first.token)
  assert.notEqual(renewed.data.id, first.id)
  assert.equal(renewed.data.expiresAt, '2027-01-04T10:00:00')
  assert.equal(call(null, 'get', `/shared/${first.token}`).status, 404)
  const view = call(null, 'get', `/shared/${renewed.data.token}`)
  assert.equal(view.status, 200)
  assert.equal(view.data.sharedBy, '공유자닉')
  assert.equal(view.data.experiences.length, 1)
  // 본문이 없으면 7일
  const again = call(ME, 'post', `/shares/${renewed.data.id}/renew`, undefined)
  assert.equal(again.data.expiresAt, '2026-12-12T10:00:00')
})

test('다시 만들기: 틀린 만료·남의 것은 실패하고 옛 링크는 그대로 열려 있다', () => {
  const { call } = makeStore()
  const share = call(ME, 'post', '/shares', body()).data
  assert.equal(
    call(ME, 'post', `/shares/${share.id}/renew`, { expiresInDays: 5 }).data.code,
    'INVALID_EXPIRY',
  )
  assert.equal(call(OTHER, 'post', `/shares/${share.id}/renew`).data.code, 'SHARE_NOT_FOUND')
  assert.equal(call(ME, 'post', '/shares/9999/renew').data.code, 'SHARE_NOT_FOUND')
  assert.equal(call(null, 'get', `/shared/${share.token}`).status, 200)
})

test('다시 만들기는 이미 만료·회수된 행도 되고, 열린 5개 중 하나를 다시 만드는 것은 한도에 걸리지 않는다', () => {
  const { call, setNow } = makeStore()
  const revoked = call(ME, 'post', '/shares', body()).data
  call(ME, 'delete', `/shares/${revoked.id}`)
  const expiring = call(ME, 'post', '/shares', body({ expiresInDays: 1 })).data
  setNow('2026-12-07T10:00:00')
  const fromRevoked = call(ME, 'post', `/shares/${revoked.id}/renew`)
  const fromExpired = call(ME, 'post', `/shares/${expiring.id}/renew`)
  assert.equal(fromRevoked.status, 201)
  assert.equal(fromExpired.status, 201)
  // 열린 개수를 5개로 채우고(위 둘 포함 2개 + 3개) 그중 하나를 다시 만든다
  const more = [0, 1, 2].map(() => call(ME, 'post', '/shares', body()).data)
  assert.equal(call(ME, 'post', '/shares', body()).data.code, 'SHARE_LIMIT')
  assert.equal(call(ME, 'post', `/shares/${more[0].id}/renew`).status, 201)
  assert.equal(call(ME, 'get', '/shares').data.content.filter((i) => i.status === 'OPEN').length, 5)
})

test('열린 5개가 있을 때 닫힌 행을 다시 만들면 409 이고 아무것도 바뀌지 않는다', () => {
  const { call } = makeStore()
  const closed = call(ME, 'post', '/shares', body()).data
  call(ME, 'delete', `/shares/${closed.id}`)
  const open = Array.from({ length: 5 }, () => call(ME, 'post', '/shares', body()).data)
  const before = JSON.stringify(call(ME, 'get', '/shares').data)
  assert.equal(call(ME, 'post', `/shares/${closed.id}/renew`).data.code, 'SHARE_LIMIT')
  assert.equal(JSON.stringify(call(ME, 'get', '/shares').data), before)
  for (const share of open) assert.equal(call(null, 'get', `/shared/${share.token}`).status, 200)
})

test('다시 만들기가 분석 때문에 막히면(409) 옛 링크를 닫지 않는다', () => {
  const { call, analyses } = makeStore()
  const share = call(ME, 'post', '/shares', body()).data
  analyses[44].status = 'INVALIDATED'
  const res = call(ME, 'post', `/shares/${share.id}/renew`)
  assert.equal(res.status, 409)
  assert.equal(res.data.code, 'ANALYSIS_INVALIDATED')
  analyses[44].status = 'CURRENT'
  assert.equal(call(null, 'get', `/shared/${share.token}`).status, 200)
})

test('공개 조회: 로그인 없이 200, 키는 허용 목록 그대로, 근거 경험은 켠 경우에만 키가 있다', () => {
  const { call } = makeStore()
  const plain = call(ME, 'post', '/shares', body()).data
  const res = call(null, 'get', `/shared/${plain.token}`)
  assert.equal(res.status, 200)
  assert.deepEqual(Object.keys(res.data).sort(), [
    'evidenceCount',
    'experienceScore',
    'expiresAt',
    'holdReason',
    'jobRoleName',
    'periodEnd',
    'periodStart',
    'preferenceScore',
    'quadrant',
    'sharedBy',
    'status',
  ])
  assert.equal(res.data.sharedBy, '익명의 탐색자')
  assert.equal(res.data.experienceScore, 72.5)
  assert.ok(!('experiences' in res.data), '끄면 빈 배열이 아니라 키 자체가 없다')

  const withExperiences = call(
    ME,
    'post',
    '/shares',
    body({ includeExperiences: true, showNickname: true }),
  ).data
  const full = call(null, 'get', `/shared/${withExperiences.token}`).data
  assert.equal(full.sharedBy, '공유자닉')
  assert.deepEqual(Object.keys(full.experiences[0]).sort(), [
    'competencies',
    'doneDate',
    'task',
    'type',
  ])
  assert.deepEqual(Object.keys(full.experiences[0].competencies[0]).sort(), ['level', 'name'])
  const text = JSON.stringify(full)
  assert.ok(!text.includes('SECRET'), '결과물 링크가 새어 나갔다')
  assert.ok(!text.includes('outputLink'))
  assert.ok(!text.includes(withExperiences.token))
})

test('공개 조회: 보류 직무는 점수 없이 보류 이유', () => {
  const { call } = makeStore()
  const share = call(ME, 'post', '/shares', { analysisId: 44, jobRoleId: 2 }).data
  const res = call(null, 'get', `/shared/${share.token}`)
  assert.equal(res.status, 200)
  assert.equal(res.data.experienceScore, null)
  assert.equal(res.data.quadrant, null)
  assert.equal(res.data.holdReason, 'EXPERIENCE_COUNT_LT_2')
})

test('공개 조회: 형식이 틀린 토큰은 404 이고 없는 토큰·회수된 토큰과 같은 문구', () => {
  const { call } = makeStore()
  const share = call(ME, 'post', '/shares', body()).data
  call(ME, 'delete', `/shares/${share.id}`)
  const unknown = call(null, 'get', `/shared/${'z'.repeat(43)}`)
  assert.equal(unknown.status, 404)
  assert.equal(unknown.data.code, 'SHARE_NOT_FOUND')
  const revoked = call(null, 'get', `/shared/${share.token}`)
  assert.equal(revoked.status, 404)
  assert.equal(revoked.data.message, unknown.data.message)
  for (const bad of [
    'abc',
    'a'.repeat(42),
    'a'.repeat(44),
    `${'a'.repeat(42)}=`,
    `${'a'.repeat(43)}\n`,
    encodeURIComponent('가'.repeat(43)),
  ]) {
    const res = call(null, 'get', `/shared/${bad}`)
    assert.equal(res.status, 404, bad)
    assert.equal(res.data.message, unknown.data.message)
  }
})

test('공개 조회: 만료는 410 SHARE_EXPIRED, 회수가 만료보다 앞선다', () => {
  const { call, setNow } = makeStore()
  const share = call(ME, 'post', '/shares', body({ expiresInDays: 1 })).data
  const revoked = call(ME, 'post', '/shares', body({ expiresInDays: 1 })).data
  call(ME, 'delete', `/shares/${revoked.id}`)
  assert.equal(call(null, 'get', `/shared/${share.token}`).status, 200)
  setNow('2026-12-06T10:00:00') // 만료 시각과 같은 순간부터 만료다 (expires_at <= now)
  const expired = call(null, 'get', `/shared/${share.token}`)
  assert.equal(expired.status, 410)
  assert.equal(expired.data.code, 'SHARE_EXPIRED')
  assert.equal(call(null, 'get', `/shared/${revoked.token}`).status, 404)
})

test('공개 조회: 분석의 근거가 지워지면 410 SHARE_UNAVAILABLE, 오래된(STALE) 분석은 200 으로 상태를 알린다', () => {
  const { call, analyses } = makeStore()
  const share = call(ME, 'post', '/shares', body()).data
  analyses[44].status = 'STALE'
  const stale = call(null, 'get', `/shared/${share.token}`)
  assert.equal(stale.status, 200)
  assert.equal(stale.data.status, 'STALE')
  analyses[44].status = 'INVALIDATED'
  const gone = call(null, 'get', `/shared/${share.token}`)
  assert.equal(gone.status, 410)
  assert.equal(gone.data.code, 'SHARE_UNAVAILABLE')
})

test('열람 횟수는 성공한 조회만 올린다', () => {
  const { call, setNow } = makeStore()
  const share = call(ME, 'post', '/shares', body({ expiresInDays: 1 })).data
  call(null, 'get', `/shared/${share.token}`)
  call(null, 'get', `/shared/${share.token}`)
  call(null, 'get', `/shared/${'q'.repeat(43)}`)
  const item = call(ME, 'get', '/shares').data.content[0]
  assert.equal(item.viewCount, 2)
  assert.equal(item.lastViewedAt, '2026-12-05T10:00:00')
  setNow('2026-12-07T10:00:00')
  call(null, 'get', `/shared/${share.token}`)
  assert.equal(call(ME, 'get', '/shares').data.content[0].viewCount, 2)
})

test('회원 전용 경로는 비로그인이면 401, 공개 조회는 로그인 없이 된다. 읽기 말고는 공개 경로가 없다', () => {
  const { call } = makeStore()
  const share = call(ME, 'post', '/shares', body()).data
  for (const [method, url] of [
    ['post', '/shares'],
    ['get', '/shares'],
    ['delete', `/shares/${share.id}`],
    ['post', `/shares/${share.id}/renew`],
  ]) {
    const res = call(null, method, url, body())
    assert.equal(res.status, 401, `${method} ${url}`)
    assert.equal(res.data.code, 'UNAUTHORIZED')
  }
  assert.equal(call(null, 'get', `/shared/${share.token}`).status, 200)
  for (const method of ['post', 'put', 'patch', 'delete']) {
    assert.equal(
      call(null, method, `/shared/${share.token}`),
      null,
      `${method} /shared/{token} 는 mock 이 받지 않는다`,
    )
  }
  assert.equal(call(ME, 'get', '/other'), null)
})

test('가짜 링크: 만료·회수·근거 삭제 상태를 멘토 화면에서 바로 볼 수 있다', () => {
  const { call } = makeStore()
  assert.equal(call(null, 'get', `/shared/${DEMO_TOKENS.expired}`).status, 410)
  assert.equal(call(null, 'get', `/shared/${DEMO_TOKENS.expired}`).data.code, 'SHARE_EXPIRED')
  assert.equal(call(null, 'get', `/shared/${DEMO_TOKENS.revoked}`).status, 404)
  assert.equal(
    call(null, 'get', `/shared/${DEMO_TOKENS.unavailable}`).data.code,
    'SHARE_UNAVAILABLE',
  )
  for (const token of Object.values(DEMO_TOKENS)) assert.match(token, /^[A-Za-z0-9_-]{43}$/)
  // 가짜 링크는 누구의 목록에도 나오지 않는다
  assert.equal(call(ME, 'get', '/shares').data.totalElements, 0)
})
