import assert from 'node:assert/strict'
import test from 'node:test'
import {
  DAILY_LIMIT,
  checkJobCompareRequest,
  jobCompareResult,
  jobComparePair,
  registerCompareJob,
} from '../src/api/mock/jobCompare.js'

const body = (ids) => ({ feature: 'JOB_COMPARE', jobRoleIds: ids })
const check = (ids, extra = {}) =>
  checkJobCompareRequest({ body: body(ids), loggedIn: true, ...extra })

test('비회원은 401', () => {
  const rejected = checkJobCompareRequest({ body: body([1, 2]), loggedIn: false })
  assert.equal(rejected.status, 401)
})

test('직무 두 개가 아니거나 서로 같으면 400 JOB_COMPARE_INVALID', () => {
  for (const ids of [undefined, [], [1], [1, 1], [1, 2, 3], [0, 2], [-1, 2], ['1', 2], [1.5, 2]]) {
    const rejected = check(ids)
    assert.equal(rejected.status, 400, JSON.stringify(ids))
    assert.equal(rejected.data.code, 'JOB_COMPARE_INVALID')
  }
})

test('없는 직무는 404 JOB_ROLE_NOT_FOUND', () => {
  const rejected = check([1, 99])
  assert.equal(rejected.status, 404)
  assert.equal(rejected.data.code, 'JOB_ROLE_NOT_FOUND')
})

test('근거가 없는 직무(QA)가 끼면 409 JOB_COMPARE_EVIDENCE_EMPTY', () => {
  for (const ids of [
    [1, 4],
    [4, 2],
  ]) {
    const rejected = check(ids)
    assert.equal(rejected.status, 409)
    assert.equal(rejected.data.code, 'JOB_COMPARE_EVIDENCE_EMPTY')
  }
})

test('하루 한도를 다 쓰면 429 AI_RATE_LIMITED(서버 문구 모양), 한도 안이면 통과', () => {
  const rejected = check([1, 2], { usedToday: DAILY_LIMIT })
  assert.equal(rejected.status, 429)
  assert.equal(rejected.data.code, 'AI_RATE_LIMITED')
  assert.match(rejected.data.message, /20회/)
  assert.equal(check([1, 2], { usedToday: DAILY_LIMIT - 1 }), null)
  // 운영자는 한도가 없다
  assert.equal(check([1, 2], { usedToday: DAILY_LIMIT, unlimited: true }), null)
})

test('같은 키를 같은 쌍에 다시 쓰면 통과(처음 작업을 돌려준다), 순서가 달라도 같은 쌍이다', () => {
  const existing = { feature: 'JOB_COMPARE', pair: jobComparePair(body([1, 2])) }
  assert.equal(check([1, 2], { existing }), null)
  assert.equal(check([2, 1], { existing }), null)
  // 한도를 다 썼어도 처음 작업을 돌려주는 것은 막지 않는다
  assert.equal(check([1, 2], { existing, usedToday: DAILY_LIMIT }), null)
})

test('같은 키를 다른 쌍이나 다른 기능에 쓰면 409 IDEMPOTENCY_KEY_REUSED', () => {
  const existing = { feature: 'JOB_COMPARE', pair: jobComparePair(body([1, 2])) }
  const other = check([1, 3], { existing })
  assert.equal(other.status, 409)
  assert.equal(other.data.code, 'IDEMPOTENCY_KEY_REUSED')
  const otherFeature = check([1, 2], { existing: { feature: 'BRIEFING', pair: null } })
  assert.equal(otherFeature.data.code, 'IDEMPOTENCY_KEY_REUSED')
})

test('쌍은 작은 id 가 a', () => {
  assert.deepEqual(jobComparePair(body([3, 1])), { a: 1, b: 3 })
  assert.equal(jobComparePair(body([2, 2])), null)
})

test('직무 1·3 쌍의 처음 작업만 AI_INVALID_OUTPUT 으로 실패한다', () => {
  assert.equal(registerCompareJob({ a: 1, b: 3 }), 'AI_INVALID_OUTPUT')
  assert.equal(registerCompareJob({ a: 1, b: 3 }), null)
  assert.equal(registerCompareJob({ a: 1, b: 2 }), null)
})

test('결과: 서버 result 모양(직무 2·관점 3·근거 id 가 evidence 에 모두 있음)', () => {
  const result = jobCompareResult({ a: 2, b: 3 })
  assert.deepEqual(
    result.jobRoles.map((r) => r.key),
    ['a', 'b'],
  )
  assert.deepEqual(
    result.items.map((i) => i.aspect),
    ['WORK', 'COMPETENCY', 'POSTING'],
  )
  const ids = [
    ...result.items.flatMap((i) => [...i.a.evidenceIds, ...i.b.evidenceIds]),
    ...result.baseline.a,
    ...result.baseline.b,
  ]
  assert.ok(ids.length > 0)
  for (const id of ids) assert.ok(Object.hasOwn(result.evidence, id), id)
  for (const item of result.items) {
    assert.ok(item.a.evidenceIds.length >= 1 && item.a.evidenceIds.length <= 3)
    const wanted = item.aspect === 'POSTING' ? 'REQ' : null
    if (wanted) assert.ok(item.a.evidenceIds.every((id) => result.evidence[id].type === wanted))
  }
  assert.ok(result.baseline.a.every((id) => result.evidence[id].type === 'BASE'))
  assert.ok(result.uncertainties.length <= 2)
})
