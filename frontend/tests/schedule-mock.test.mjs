import assert from 'node:assert/strict'
import test from 'node:test'
import { createScheduleStore } from '../src/api/mock/scheduleStore.js'

// 내 일정 mock 이 서버(ScheduleService·ScheduleController)와 같은 규칙으로 답하는지 본다.
// 사용자: 2(나) · 3(다른 회원). 공고 1·2 가 있고 99 는 없다.

const ME = 2
const OTHER = 3
const POSTINGS = {
  1: { id: 1, title: '백엔드 신입', company: '테스트회사' },
  2: { id: 2, title: '데이터 분석가', company: '테스트회사' },
}

function makeStore() {
  const store = createScheduleStore({ findPosting: (id) => POSTINGS[id] ?? null })
  const call = (userId, method, url, body = {}, params = {}) =>
    store.handle({ method, url, body, params, userId })
  const create = (userId, body) => call(userId, 'post', '/schedules', body)
  const change = (userId, id, body) => call(userId, 'patch', `/schedules/${id}`, body)
  const remove = (userId, id) => call(userId, 'delete', `/schedules/${id}`)
  const list = (userId, from = '2026-12-01', to = '2026-12-31') =>
    call(userId, 'get', '/schedules', {}, { from, to })
  return { store, call, create, change, remove, list }
}

const body = (extra = {}) => ({ type: 'ETC', title: '일정', scheduleDate: '2026-12-10', ...extra })
const titles = (res) => res.data.items.map((i) => i.title)

const KEYS = [
  'company',
  'id',
  'memo',
  'postingId',
  'postingTitle',
  'scheduleDate',
  'scheduleTime',
  'title',
  'type',
]

test('만들면 201 과 키 아홉 개뿐인 응답이고 없는 값은 null 이다', () => {
  const { create } = makeStore()
  const bare = create(ME, body())
  assert.equal(bare.status, 201)
  assert.deepEqual(Object.keys(bare.data).sort(), KEYS)
  assert.equal(bare.data.scheduleTime, null)
  assert.equal(bare.data.memo, null)
  assert.equal(bare.data.postingId, null)
  assert.equal(bare.data.postingTitle, null)
  assert.equal(bare.data.company, null)
  const full = create(
    ME,
    body({
      type: 'INTERVIEW',
      title: ' 면접 ',
      scheduleTime: '14:30',
      memo: ' 화상 ',
      postingId: 1,
    }),
  )
  assert.equal(full.status, 201)
  assert.equal(full.data.title, '면접')
  assert.equal(full.data.scheduleTime, '14:30')
  assert.equal(full.data.memo, '화상')
  assert.equal(full.data.postingId, 1)
  assert.equal(full.data.postingTitle, '백엔드 신입')
  assert.equal(full.data.company, '테스트회사')
  assert.notEqual(full.data.id, bare.data.id)
})

test('세 종류를 모두 만들 수 있고, 메모·시각이 공백이면 없음이다', () => {
  const { create } = makeStore()
  for (const type of ['DEADLINE', 'INTERVIEW', 'ETC'])
    assert.equal(create(ME, body({ type })).status, 201)
  const blank = create(ME, body({ memo: '   ', scheduleTime: '  ' }))
  assert.equal(blank.data.memo, null)
  assert.equal(blank.data.scheduleTime, null)
})

test('값 검사: 한 줄이 한 규칙이다 (400 코드와 순서)', () => {
  const { create } = makeStore()
  const cases = [
    ['제목 없음', { title: undefined }, 'VALIDATION_FAILED'],
    ['제목 공백', { title: '   ' }, 'VALIDATION_FAILED'],
    ['제목 101자', { title: '가'.repeat(101) }, 'VALIDATION_FAILED'],
    ['메모 501자', { memo: '가'.repeat(501) }, 'VALIDATION_FAILED'],
    ['공고 번호 0', { postingId: 0 }, 'VALIDATION_FAILED'],
    ['공고 번호 음수', { postingId: -3 }, 'VALIDATION_FAILED'],
    ['종류 없음', { type: undefined }, 'INVALID_SCHEDULE_TYPE'],
    ['모르는 종류', { type: 'MEETING' }, 'INVALID_SCHEDULE_TYPE'],
    ['소문자 종류', { type: 'etc' }, 'INVALID_SCHEDULE_TYPE'],
    ['날짜 없음', { scheduleDate: undefined }, 'INVALID_SCHEDULE_DATE'],
    ['날짜 빈 문자열', { scheduleDate: '' }, 'INVALID_SCHEDULE_DATE'],
    ['없는 날짜', { scheduleDate: '2026-02-30' }, 'INVALID_SCHEDULE_DATE'],
    ['구분자 없는 날짜', { scheduleDate: '20261210' }, 'INVALID_SCHEDULE_DATE'],
    ['2000년 전', { scheduleDate: '1999-12-31' }, 'INVALID_SCHEDULE_DATE'],
    ['2100년 뒤', { scheduleDate: '2101-01-01' }, 'INVALID_SCHEDULE_DATE'],
    ['시각 24시', { scheduleTime: '24:00' }, 'INVALID_SCHEDULE_TIME'],
    ['시각 한 자리', { scheduleTime: '9:30' }, 'INVALID_SCHEDULE_TIME'],
    ['시각 초 포함', { scheduleTime: '09:30:00' }, 'INVALID_SCHEDULE_TIME'],
  ]
  for (const [name, extra, code] of cases) {
    const res = create(ME, { ...body(), ...extra })
    assert.equal(res.status, 400, name)
    assert.equal(res.data.code, code, name)
  }
  assert.equal(
    create(
      ME,
      body({
        title: '가'.repeat(100),
        memo: '나'.repeat(500),
        scheduleTime: '23:59',
        scheduleDate: '2100-12-31',
      }),
    ).status,
    201,
  )
})

test('값 검사 순서: 제목·메모(VALIDATION_FAILED) → 종류 → 날짜 → 시각, 오류가 났으면 저장하지 않는다', () => {
  const { create, list } = makeStore()
  assert.equal(
    create(ME, { type: 'MEETING', title: '', scheduleDate: 'x', scheduleTime: 'y' }).data.code,
    'VALIDATION_FAILED',
  )
  assert.equal(
    create(ME, { type: 'MEETING', title: 't', scheduleDate: 'x', scheduleTime: 'y' }).data.code,
    'INVALID_SCHEDULE_TYPE',
  )
  assert.equal(
    create(ME, { type: 'ETC', title: 't', scheduleDate: 'x', scheduleTime: 'y' }).data.code,
    'INVALID_SCHEDULE_DATE',
  )
  assert.equal(
    create(ME, { type: 'ETC', title: 't', scheduleDate: '2026-12-10', scheduleTime: 'y' }).data
      .code,
    'INVALID_SCHEDULE_TIME',
  )
  assert.equal(list(ME).data.items.length, 0)
})

test('VALIDATION_FAILED 는 fieldErrors 에 칸 이름을 담는다', () => {
  const { create } = makeStore()
  const res = create(ME, { ...body(), title: '', memo: '가'.repeat(501) })
  assert.deepEqual(res.data.fieldErrors.map((e) => e.field).sort(), ['memo', 'title'])
  assert.ok(res.data.fieldErrors.every((e) => e.reason))
})

test('없는 공고는 404 POSTING_NOT_FOUND 이고 만들어지지 않는다', () => {
  const { create, list } = makeStore()
  const res = create(ME, body({ postingId: 99 }))
  assert.equal(res.status, 404)
  assert.equal(res.data.code, 'POSTING_NOT_FOUND')
  assert.equal(list(ME).data.items.length, 0)
})

test('일정은 500개까지이고 넘으면 409 SCHEDULE_LIMIT, 사람마다 따로 센다', () => {
  const { create, remove } = makeStore()
  let lastId = 0
  for (let i = 0; i < 500; i++) lastId = create(ME, body({ title: `일정 ${i}` })).data.id
  const over = create(ME, body())
  assert.equal(over.status, 409)
  assert.equal(over.data.code, 'SCHEDULE_LIMIT')
  assert.equal(create(OTHER, body()).status, 201)
  assert.equal(remove(ME, lastId).status, 204)
  assert.equal(create(ME, body()).status, 201)
})

test('목록: 날짜 → 시각 미정이 먼저 → 시각 → id 순서', () => {
  const { create, list } = makeStore()
  create(ME, body({ title: '12/11 오전', scheduleDate: '2026-12-11', scheduleTime: '09:00' }))
  create(ME, body({ title: '12/10 오후', scheduleTime: '15:00' }))
  create(ME, body({ title: '12/10 미정 A' }))
  create(ME, body({ title: '12/10 오전', scheduleTime: '09:30' }))
  create(ME, body({ title: '12/10 미정 B' }))
  create(ME, body({ title: '12/10 오전 같은 시각', scheduleTime: '09:30' }))
  create(ME, body({ title: '12/09', scheduleDate: '2026-12-09', scheduleTime: '23:00' }))
  assert.deepEqual(titles(list(ME)), [
    '12/09',
    '12/10 미정 A',
    '12/10 미정 B',
    '12/10 오전',
    '12/10 오전 같은 시각',
    '12/10 오후',
    '12/11 오전',
  ])
})

test('목록: from·to 날짜를 포함하고 밖은 빠지며 남의 일정은 섞이지 않는다', () => {
  const { create, list } = makeStore()
  create(ME, body({ title: '범위 앞', scheduleDate: '2026-11-30' }))
  create(ME, body({ title: '첫날', scheduleDate: '2026-12-01' }))
  create(ME, body({ title: '마지막 날', scheduleDate: '2026-12-31' }))
  create(ME, body({ title: '범위 뒤', scheduleDate: '2027-01-01' }))
  create(OTHER, body({ title: '남의 일정' }))
  assert.deepEqual(titles(list(ME)), ['첫날', '마지막 날'])
  assert.deepEqual(titles(list(ME, '2026-12-31', '2026-12-31')), ['마지막 날'])
  assert.deepEqual(titles(list(OTHER)), ['남의 일정'])
  assert.deepEqual(list(ME, '2030-01-01', '2030-01-31').data, { items: [] })
})

test('목록: 범위가 틀리면 400 INVALID_DATE_RANGE', () => {
  const { call } = makeStore()
  const get = (params) => call(ME, 'get', '/schedules', {}, params)
  const bad = [
    {},
    { from: '2026-12-01' },
    { to: '2026-12-31' },
    { from: '', to: '' },
    { from: '2026-12-01', to: '내일' },
    { from: '2026-02-30', to: '2026-03-01' },
    { from: '2026-12-31', to: '2026-12-01' },
    { from: '2026-01-01', to: '2027-01-02' },
    { from: '1999-12-31', to: '2000-01-02' },
    { from: '2100-12-30', to: '2101-01-01' },
    { from: '20261201', to: '20261231' },
  ]
  for (const params of bad) {
    const res = get(params)
    assert.equal(res.status, 400, JSON.stringify(params))
    assert.equal(res.data.code, 'INVALID_DATE_RANGE', JSON.stringify(params))
  }
  // 366일(윤년 한 해, 365일+1)까지는 받고 하루짜리와 끝 날짜도 받는다
  for (const params of [
    { from: '2028-01-01', to: '2028-12-31' },
    { from: '2026-01-01', to: '2027-01-01' },
    { from: '2000-01-01', to: '2000-01-01' },
    { from: '2100-12-31', to: '2100-12-31' },
  ]) {
    assert.equal(get(params).status, 200, JSON.stringify(params))
  }
})

test('바꾸기: 200 과 같은 id, 통째로 바꾼다 (안 보낸 시각·메모·공고는 비운다)', () => {
  const { create, change, list } = makeStore()
  const made = create(
    ME,
    body({ type: 'DEADLINE', title: '처음', scheduleTime: '10:00', memo: '메모', postingId: 1 }),
  )
  const res = change(ME, made.data.id, {
    type: 'INTERVIEW',
    title: '나중',
    scheduleDate: '2026-12-12',
  })
  assert.equal(res.status, 200)
  assert.equal(res.data.id, made.data.id)
  assert.equal(res.data.type, 'INTERVIEW')
  assert.equal(res.data.scheduleDate, '2026-12-12')
  assert.equal(res.data.scheduleTime, null)
  assert.equal(res.data.memo, null)
  assert.equal(res.data.postingId, null)
  assert.equal(res.data.postingTitle, null)
  assert.equal(list(ME).data.items.length, 1)
})

test('바꾸기: 값이 틀리면 400 이고 기존 일정은 그대로이다', () => {
  const { create, change, list } = makeStore()
  const made = create(ME, body({ title: '그대로', scheduleTime: '10:00' }))
  for (const extra of [
    { type: 'MEETING' },
    { scheduleDate: '2026-13-01' },
    { scheduleTime: '25:00' },
    { title: '' },
  ]) {
    assert.equal(change(ME, made.data.id, { ...body(), ...extra }).status, 400)
  }
  assert.equal(change(ME, made.data.id, body({ postingId: 99 })).data.code, 'POSTING_NOT_FOUND')
  assert.equal(list(ME).data.items[0].title, '그대로')
  assert.equal(list(ME).data.items[0].scheduleTime, '10:00')
})

test('바꾸기·지우기: 남의 일정·없는 일정은 같은 404 SCHEDULE_NOT_FOUND 이고 일정 404 가 공고 404 보다 먼저다', () => {
  const { create, change, remove, list } = makeStore()
  const theirs = create(OTHER, body({ title: '남의 일정' }))
  for (const res of [
    change(ME, theirs.data.id, body({ title: '뺏기' })),
    remove(ME, theirs.data.id),
    change(ME, 9999, body()),
    remove(ME, 9999),
    change(ME, 9999, body({ postingId: 99 })),
  ]) {
    assert.equal(res.status, 404)
    assert.equal(res.data.code, 'SCHEDULE_NOT_FOUND')
  }
  assert.deepEqual(titles(list(OTHER)), ['남의 일정'])
})

test('지우기: 204 이고 다시 지우면 404 이다', () => {
  const { create, remove, list } = makeStore()
  const made = create(ME, body())
  assert.equal(remove(ME, made.data.id).status, 204)
  assert.equal(list(ME).data.items.length, 0)
  assert.equal(remove(ME, made.data.id).status, 404)
})

test('비로그인은 모든 요청이 401 이고 이 mock 의 주소가 아니면 null 이다', () => {
  const { call } = makeStore()
  for (const [method, url] of [
    ['get', '/schedules'],
    ['post', '/schedules'],
    ['patch', '/schedules/1'],
    ['delete', '/schedules/1'],
  ]) {
    for (const userId of [null, undefined]) {
      const res = call(userId, method, url)
      assert.equal(res.status, 401, `${method} ${url}`)
      assert.equal(res.data.code, 'UNAUTHORIZED')
    }
  }
  assert.equal(call(ME, 'get', '/scraps'), null)
  assert.equal(call(ME, 'get', '/schedules/abc'), null)
  assert.equal(call(ME, 'put', '/schedules'), null)
  assert.equal(call(ME, 'get', '/schedules/1'), null)
})

test('회원마다 일정이 따로이다 (같은 번호 공간에서 서로 못 건드린다)', () => {
  const { create, remove, list } = makeStore()
  const mine = create(ME, body({ title: '내 일정' }))
  create(OTHER, body({ title: '남의 일정' }))
  assert.equal(remove(OTHER, mine.data.id).status, 404)
  assert.deepEqual(titles(list(ME)), ['내 일정'])
})
