import assert from 'node:assert/strict'
import test from 'node:test'
import {
  COMPARE_SIZE,
  compareButtonState,
  compareLocation,
  compareToggleLabel,
  comparePayload,
  compareQuery,
  compareRequestKey,
  firstRequestKey,
  freshRequestKey,
  isCanonicalQuery,
  isSelectionLocked,
  normalizePair,
  parseCompareQuery,
  queryProblemMessage,
  requestProblem,
  toggleSelection,
} from '../src/features/jobCompare/jobCompareRules.ts'

test('직무 쌍은 작은 id 가 a 가 되고, 같거나 올바르지 않으면 null', () => {
  assert.deepEqual(normalizePair(5, 3), { a: 3, b: 5 })
  assert.deepEqual(normalizePair(3, 5), { a: 3, b: 5 })
  assert.deepEqual(normalizePair('5', '3'), { a: 3, b: 5 })
  assert.equal(normalizePair(3, 3), null)
  for (const bad of [
    0,
    -1,
    1.5,
    NaN,
    'x',
    '03',
    '1e2',
    null,
    undefined,
    Number.MAX_SAFE_INTEGER + 2,
  ]) {
    assert.equal(normalizePair(bad, 2), null, String(bad))
  }
})

test('요청 키: 처음 키는 쌍이 같으면 순서가 달라도 같고, 다시 받기 키는 매번 다르다', () => {
  const pair = normalizePair(5, 3)
  assert.equal(firstRequestKey(pair), 'job-compare-3-5')
  assert.equal(firstRequestKey(normalizePair(3, 5)), firstRequestKey(pair))
  assert.equal(freshRequestKey(pair, 1700), 'job-compare-3-5-1700')
  assert.notEqual(freshRequestKey(pair, 1700), freshRequestKey(pair, 1701))
  assert.notEqual(freshRequestKey(pair, 1700), firstRequestKey(pair))
  assert.equal(compareRequestKey(pair, false, 1700), 'job-compare-3-5')
  assert.equal(compareRequestKey(pair, true, 1700), 'job-compare-3-5-1700')
})

test('POST 본문 값은 정렬된 직무 id 두 개', () => {
  assert.deepEqual(comparePayload({ a: 3, b: 5 }), { jobRoleIds: [3, 5] })
})

test('주소 검사: 없으면 MISSING, 같으면 SAME, 숫자가 아니면 INVALID, 거꾸로 적어도 정렬해 받는다', () => {
  assert.deepEqual(parseCompareQuery({ a: '3', b: '5' }), { ok: true, pair: { a: 3, b: 5 } })
  assert.deepEqual(parseCompareQuery({ a: '5', b: '3' }), { ok: true, pair: { a: 3, b: 5 } })
  const reason = (q) => parseCompareQuery(q).reason
  assert.equal(reason({}), 'MISSING')
  assert.equal(reason({ a: '3' }), 'MISSING')
  assert.equal(reason({ a: '', b: '5' }), 'MISSING')
  assert.equal(reason({ a: null, b: '5' }), 'MISSING')
  assert.equal(reason({ a: '4', b: '4' }), 'SAME')
  assert.equal(reason({ a: 'x', b: '5' }), 'INVALID')
  assert.equal(reason({ a: '0', b: '5' }), 'INVALID')
  assert.equal(reason({ a: '-2', b: '5' }), 'INVALID')
  assert.equal(reason({ a: '1.5', b: '5' }), 'INVALID')
  assert.equal(reason({ a: ['3', '4'], b: '5' }), 'INVALID')
})

test('주소 안내 문구는 문제마다 다르다', () => {
  const texts = ['MISSING', 'SAME', 'INVALID'].map(queryProblemMessage)
  assert.equal(new Set(texts).size, 3)
  assert.match(queryProblemMessage('SAME'), /서로 다른 직무/)
})

test('정렬된 주소인지 알아보고, 이동 대상도 정렬해서 만든다', () => {
  const pair = { a: 3, b: 5 }
  assert.equal(isCanonicalQuery({ a: '3', b: '5' }, pair), true)
  assert.equal(isCanonicalQuery({ a: '5', b: '3' }, pair), false)
  assert.deepEqual(compareQuery(pair), { a: '3', b: '5' })
  assert.deepEqual(compareLocation(5, 3), { name: 'JobCompare', query: { a: '3', b: '5' } })
  assert.equal(compareLocation(3, 3), null)
})

test('S-17 선택: 고르고 빼고, 두 개가 넘으면 더하지 않는다', () => {
  const [x, y, z] = [1, 2, 3].map((id) => ({ id, name: `직무${id}` }))
  assert.equal(COMPARE_SIZE, 2)
  let selected = toggleSelection([], x)
  selected = toggleSelection(selected, y)
  assert.deepEqual(
    selected.map((s) => s.id),
    [1, 2],
  )
  assert.deepEqual(
    toggleSelection(selected, z).map((s) => s.id),
    [1, 2],
  )
  assert.deepEqual(
    toggleSelection(selected, x).map((s) => s.id),
    [2],
  )
  // 원래 배열은 건드리지 않는다
  assert.deepEqual(
    selected.map((s) => s.id),
    [1, 2],
  )
})

test('두 개를 골랐으면 고르지 않은 카드만 잠긴다', () => {
  const picked = [
    { id: 1, name: 'a' },
    { id: 2, name: 'b' },
  ]
  assert.equal(isSelectionLocked(picked, 3), true)
  assert.equal(isSelectionLocked(picked, 1), false)
  assert.equal(isSelectionLocked(picked.slice(0, 1), 3), false)
  assert.equal(isSelectionLocked([], 3), false)
})

test('직무 비교 버튼: 비회원은 몇 개를 골라도 LOGIN, 회원은 정확히 두 개일 때만 READY', () => {
  assert.equal(compareButtonState(2, false), 'LOGIN')
  assert.equal(compareButtonState(0, false), 'LOGIN')
  assert.equal(compareButtonState(0, true), 'NEED_MORE')
  assert.equal(compareButtonState(1, true), 'NEED_MORE')
  assert.equal(compareButtonState(2, true), 'READY')
})

test('접수 단계 오류 분류: 400·404·409(근거 없음)는 막힘, 키 재사용은 새 키, 나머지는 띠가 맡는다', () => {
  for (const code of ['JOB_COMPARE_INVALID', 'JOB_ROLE_NOT_FOUND', 'JOB_COMPARE_EVIDENCE_EMPTY']) {
    assert.equal(requestProblem({ code }), 'blocked', code)
  }
  assert.equal(requestProblem({ code: 'IDEMPOTENCY_KEY_REUSED' }), 'rekey')
  for (const code of ['AI_RATE_LIMITED', 'AI_INVALID_OUTPUT', 'NETWORK_ERROR', 'AI_JOB_FAILED']) {
    assert.equal(requestProblem({ code }), null, code)
  }
  assert.equal(requestProblem(null), null)
})

test('체크박스 읽기 라벨은 조사 없이 이름을 뒤에 둔다(받침 있는 이름도 같은 꼴)', () => {
  assert.equal(compareToggleLabel('백엔드 개발자'), '직무 비교에 담기: 백엔드 개발자')
  assert.equal(compareToggleLabel('데이터 분석가'), '직무 비교에 담기: 데이터 분석가')
  assert.doesNotMatch(compareToggleLabel('백엔드 개발자'), /을\(를\)/)
})
