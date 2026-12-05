import assert from 'node:assert/strict'
import test from 'node:test'
import { createApplicationStore } from '../src/api/mock/applicationStore.js'

// 지원 상태 mock 이 서버(ApplicationService·ApplicationController)와 같은 규칙으로 답하는지 본다.
// 사용자: 2(나) · 3(다른 회원). 공고 1(마감일 있음)·2(마감 지남)·3(마감일 없음)이 있고 99 는 없다.

const ME = 2
const OTHER = 3
const POSTINGS = {
  1: { id: 1, title: '백엔드 신입', company: '회사 A', expiresAt: '2099-12-31' },
  2: { id: 2, title: '데이터 분석가', company: '회사 B', expiresAt: '2020-01-01' },
  3: { id: 3, title: '상시 채용', company: '회사 C', expiresAt: null },
}

function makeStore() {
  let tick = 0
  const store = createApplicationStore({
    findPosting: (id) => POSTINGS[id] ?? null,
    today: () => '2026-12-05',
    // 호출마다 1초씩 늦어지는 시각 (수정이 최근인 순서를 확인하려고)
    now: () => `2026-12-05T10:00:${String(tick++).padStart(2, '0')}`,
  })
  const call = (userId, method, url, body = {}, params = {}) =>
    store.handle({ method, url, body, params, userId })
  const put = (userId, posting, body) =>
    call(userId, 'put', `/postings/${posting}/application`, body)
  const get = (userId, posting) => call(userId, 'get', `/postings/${posting}/application`)
  const del = (userId, posting) => call(userId, 'delete', `/postings/${posting}/application`)
  const list = (userId, params) => call(userId, 'get', '/applications', {}, params)
  return { store, call, put, get, del, list }
}

const KEYS = [
  'appliedAt',
  'company',
  'expired',
  'expiresAt',
  'id',
  'memo',
  'postingId',
  'status',
  'title',
  'updatedAt',
]

test('처음 저장은 201 과 키 열 개뿐인 응답, 다시 저장하면 200 이다', () => {
  const { put, get } = makeStore()
  const first = put(ME, 1, { status: 'PLANNED', memo: '서류 준비' })
  assert.equal(first.status, 201)
  assert.deepEqual(Object.keys(first.data).sort(), KEYS)
  assert.equal(first.data.title, '백엔드 신입')
  assert.equal(first.data.expired, false)
  assert.equal(first.data.appliedAt, '')
  const second = put(ME, 1, { status: 'APPLIED', memo: '서류 준비', appliedAt: '2026-12-01' })
  assert.equal(second.status, 200)
  assert.equal(second.data.id, first.data.id)
  assert.equal(get(ME, 1).data.status, 'APPLIED')
  assert.equal(get(ME, 1).data.appliedAt, '2026-12-01')
})

test('같은 내용으로 두 번 저장해도 결과와 행 수가 같다', () => {
  const { put, list } = makeStore()
  const body = { status: 'APPLIED', memo: '메모', appliedAt: '2026-12-01' }
  const a = put(ME, 1, body)
  const b = put(ME, 1, body)
  assert.equal(b.status, 200)
  for (const key of ['id', 'status', 'memo', 'appliedAt', 'title'])
    assert.equal(b.data[key], a.data[key])
  assert.equal(list(ME).data.totalElements, 1)
})

test('저장은 통째로 바꾼다: 안 보낸 메모·지원일은 비운다', () => {
  const { put } = makeStore()
  put(ME, 1, { status: 'APPLIED', memo: '처음', appliedAt: '2026-12-01' })
  const res = put(ME, 1, { status: 'INTERVIEW' })
  assert.equal(res.data.memo, '')
  assert.equal(res.data.appliedAt, '')
})

test('메모는 앞뒤 공백을 지우고 공백뿐이면 없음이다', () => {
  const { put } = makeStore()
  assert.equal(put(ME, 1, { status: 'APPLIED', memo: '  공백 메모 \n' }).data.memo, '공백 메모')
  assert.equal(put(ME, 1, { status: 'APPLIED', memo: '   ' }).data.memo, '')
})

const INVALID = [
  ['상태 없음', {}, 'INVALID_STATUS'],
  ['상태 null', { status: null }, 'INVALID_STATUS'],
  ['상태 빈 문자열', { status: '' }, 'INVALID_STATUS'],
  ['모르는 상태', { status: 'HIRED' }, 'INVALID_STATUS'],
  ['소문자 상태', { status: 'applied' }, 'INVALID_STATUS'],
  ['메모 501자', { status: 'APPLIED', memo: '가'.repeat(501) }, 'VALIDATION_FAILED'],
  ['메모 501자가 상태 오류보다 먼저', { status: 'X', memo: '가'.repeat(501) }, 'VALIDATION_FAILED'],
  ['지원일 월 오류', { status: 'APPLIED', appliedAt: '2026-13-01' }, 'INVALID_APPLIED_AT'],
  ['지원일 없는 날짜', { status: 'APPLIED', appliedAt: '2026-02-30' }, 'INVALID_APPLIED_AT'],
  ['지원일 구분자 없음', { status: 'APPLIED', appliedAt: '20261201' }, 'INVALID_APPLIED_AT'],
  ['지원일 일시', { status: 'APPLIED', appliedAt: '2026-12-01T10:00:00' }, 'INVALID_APPLIED_AT'],
  ['지원일 2000년 전', { status: 'APPLIED', appliedAt: '1999-12-31' }, 'INVALID_APPLIED_AT'],
  ['지원일 2100년 뒤', { status: 'APPLIED', appliedAt: '2101-01-01' }, 'INVALID_APPLIED_AT'],
  [
    '지원 예정에는 지원일 없음',
    { status: 'PLANNED', appliedAt: '2026-12-01' },
    'INVALID_APPLIED_AT',
  ],
]
for (const [name, body, code] of INVALID) {
  test(`잘못된 값은 400 ${code} 이고 저장되지 않는다: ${name}`, () => {
    const { put, list } = makeStore()
    const res = put(ME, 1, body)
    assert.equal(res.status, 400)
    assert.equal(res.data.code, code)
    assert.equal(list(ME).data.totalElements, 0)
  })
}

test('메모 501자는 fieldErrors 에 memo 가 있고 오류 본문 모양은 서버와 같다', () => {
  const { put } = makeStore()
  const res = put(ME, 1, { status: 'APPLIED', memo: '가'.repeat(501) })
  assert.equal(res.data.fieldErrors[0].field, 'memo')
  assert.deepEqual(Object.keys(res.data).sort(), ['code', 'fieldErrors', 'message', 'requestId'])
  // 정확히 500자는 받는다
  assert.equal(put(ME, 1, { status: 'APPLIED', memo: '가'.repeat(500) }).status, 201)
})

test('잘못된 값은 기존 행을 바꾸지 않는다', () => {
  const { put, get } = makeStore()
  put(ME, 1, { status: 'APPLIED', memo: '그대로', appliedAt: '2026-12-01' })
  assert.equal(put(ME, 1, { status: 'HIRED', memo: '바뀜' }).status, 400)
  assert.equal(get(ME, 1).data.memo, '그대로')
  assert.equal(get(ME, 1).data.status, 'APPLIED')
})

test('없는 공고는 저장도 조회도 404 POSTING_NOT_FOUND 다', () => {
  const { put, get, list } = makeStore()
  const saved = put(ME, 99, { status: 'APPLIED' })
  assert.equal(saved.status, 404)
  assert.equal(saved.data.code, 'POSTING_NOT_FOUND')
  const read = get(ME, 99)
  assert.equal(read.status, 404)
  assert.equal(read.data.code, 'POSTING_NOT_FOUND')
  assert.equal(list(ME).data.totalElements, 0)
})

test('남긴 적 없으면 404 APPLICATION_NOT_FOUND 다', () => {
  const { get } = makeStore()
  const res = get(ME, 1)
  assert.equal(res.status, 404)
  assert.equal(res.data.code, 'APPLICATION_NOT_FOUND')
})

test('마감이 지난 공고는 expired true, 마감일 없으면 false', () => {
  const { put, get } = makeStore()
  put(ME, 2, { status: 'PLANNED' })
  put(ME, 3, { status: 'PLANNED' })
  assert.equal(get(ME, 2).data.expired, true)
  assert.equal(get(ME, 3).data.expired, false)
  assert.equal(get(ME, 3).data.expiresAt, null)
})

test('삭제는 204 이고 이미 없어도(없는 공고여도) 204 다', () => {
  const { put, get, del } = makeStore()
  put(ME, 1, { status: 'APPLIED' })
  assert.equal(del(ME, 1).status, 204)
  assert.equal(get(ME, 1).data.code, 'APPLICATION_NOT_FOUND')
  assert.equal(del(ME, 1).status, 204)
  assert.equal(del(ME, 99).status, 204)
  assert.equal(put(ME, 1, { status: 'PLANNED' }).status, 201) // 지운 뒤 다시 저장하면 새로 만든다
})

test('남의 지원 상태는 조회되지 않고 지워지지도 목록에 섞이지도 않는다', () => {
  const { put, get, del, list } = makeStore()
  put(OTHER, 1, { status: 'INTERVIEW', memo: '남의 비밀 메모' })
  assert.equal(get(ME, 1).status, 404)
  assert.equal(del(ME, 1).status, 204)
  assert.equal(get(OTHER, 1).data.memo, '남의 비밀 메모')
  assert.equal(list(ME).data.totalElements, 0)
  put(ME, 1, { status: 'PLANNED' })
  assert.equal(get(ME, 1).data.status, 'PLANNED')
  assert.equal(get(OTHER, 1).data.status, 'INTERVIEW')
  assert.equal(JSON.stringify(list(ME).data).includes('남의 비밀 메모'), false)
})

test('목록은 수정이 최근인 순서이고 다시 저장한 공고가 맨 앞으로 온다', () => {
  const { put, list } = makeStore()
  put(ME, 1, { status: 'PLANNED' })
  put(ME, 2, { status: 'APPLIED' })
  put(ME, 3, { status: 'OFFER' })
  assert.deepEqual(
    list(ME).data.content.map((i) => i.postingId),
    [3, 2, 1],
  )
  put(ME, 1, { status: 'INTERVIEW' })
  assert.deepEqual(
    list(ME).data.content.map((i) => i.postingId),
    [1, 3, 2],
  )
})

test('수정 시각이 같으면 나중에 만든 것이 먼저다 (서버 ORDER BY updated_at DESC, id DESC)', () => {
  const store = createApplicationStore({
    findPosting: (id) => POSTINGS[id] ?? null,
    today: () => '2026-12-05',
    now: () => '2026-12-05T10:00:00',
  })
  for (const posting of [1, 2, 3])
    store.handle({
      method: 'put',
      url: `/postings/${posting}/application`,
      body: { status: 'APPLIED' },
      params: {},
      userId: ME,
    })
  const listed = store.handle({ method: 'get', url: '/applications', params: {}, userId: ME })
  assert.deepEqual(
    listed.data.content.map((i) => i.postingId),
    [3, 2, 1],
  )
})

test('목록은 상태별로 거르고 전체 수를 주며 빈 status 는 거르지 않는다', () => {
  const { put, list } = makeStore()
  put(ME, 1, { status: 'APPLIED' })
  put(ME, 2, { status: 'APPLIED' })
  put(ME, 3, { status: 'REJECTED' })
  assert.equal(list(ME).data.totalElements, 3)
  const applied = list(ME, { status: 'APPLIED' }).data
  assert.equal(applied.totalElements, 2)
  assert.deepEqual(
    applied.content.map((i) => i.status),
    ['APPLIED', 'APPLIED'],
  )
  assert.equal(list(ME, { status: 'OFFER' }).data.totalElements, 0)
  assert.deepEqual(list(ME, { status: 'OFFER' }).data.content, [])
  assert.equal(list(ME, { status: '' }).data.totalElements, 3)
})

test('목록은 쪽으로 나누고 항목은 정해진 키뿐이다', () => {
  const { put, list } = makeStore()
  put(ME, 1, { status: 'PLANNED' })
  put(ME, 2, { status: 'PLANNED' })
  put(ME, 3, { status: 'PLANNED' })
  const first = list(ME, { page: 0, size: 2 }).data
  assert.equal(first.content.length, 2)
  assert.equal(first.page, 0)
  assert.equal(first.size, 2)
  assert.equal(first.totalElements, 3)
  assert.deepEqual(Object.keys(first.content[0]).sort(), KEYS)
  assert.equal(list(ME, { page: 1, size: 2 }).data.content.length, 1)
  assert.deepEqual(list(ME, { page: 2, size: 2 }).data.content, [])
})

test('쪽·상태 값이 틀리면 400 이고 쪽 오류가 상태 오류보다 먼저다', () => {
  const { list } = makeStore()
  for (const params of [{ page: -1 }, { size: 0 }, { size: 51 }, { page: 'x' }]) {
    const res = list(ME, params)
    assert.equal(res.status, 400, JSON.stringify(params))
    assert.equal(res.data.code, 'INVALID_PAGE')
  }
  for (const status of ['HIRED', 'applied', 'APPLIED,OFFER']) {
    const res = list(ME, { status })
    assert.equal(res.status, 400)
    assert.equal(res.data.code, 'INVALID_STATUS')
  }
  assert.equal(list(ME, { status: 'HIRED', size: 0 }).data.code, 'INVALID_PAGE')
  assert.equal(list(ME, { size: 50 }).status, 200)
})

test('로그인하지 않으면 모든 요청이 401 UNAUTHORIZED 다', () => {
  const { call } = makeStore()
  for (const [method, url] of [
    ['get', '/postings/1/application'],
    ['put', '/postings/1/application'],
    ['delete', '/postings/1/application'],
    ['get', '/applications'],
  ]) {
    for (const userId of [null, undefined]) {
      const res = call(userId, method, url, { status: 'APPLIED' })
      assert.equal(res.status, 401, `${method} ${url}`)
      assert.equal(res.data.code, 'UNAUTHORIZED')
    }
  }
})

test('이 mock 의 경로가 아니면 null 을 돌려 다른 mock 에 넘긴다', () => {
  const { call } = makeStore()
  assert.equal(call(ME, 'get', '/postings/1'), null)
  assert.equal(call(ME, 'get', '/postings/live'), null)
  assert.equal(call(ME, 'get', '/scraps'), null)
  assert.equal(call(ME, 'patch', '/postings/1/application'), null)
  assert.equal(call(ME, 'post', '/applications'), null)
})
