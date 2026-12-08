import assert from 'node:assert/strict'
import test from 'node:test'
import {
  applyQueryPatches,
  parseOneOf,
  parsePage,
  queryRaw,
  withQueryValue,
} from '../src/utils/queryState.ts'

test('queryRaw: 문자열·배열·없음을 첫 문자열로 만든다', () => {
  assert.equal(queryRaw('3'), '3')
  assert.equal(queryRaw(['a', 'b']), 'a')
  assert.equal(queryRaw(undefined), '')
  assert.equal(queryRaw(null), '')
  assert.equal(queryRaw([null]), '')
})

test('parsePage: 0 이상 정수만 받고 나머지는 0', () => {
  assert.equal(parsePage('2'), 2)
  assert.equal(parsePage('0'), 0)
  assert.equal(parsePage('-1'), 0)
  assert.equal(parsePage('abc'), 0)
  assert.equal(parsePage(''), 0)
})

test('parseOneOf: 허용한 값만 받는다', () => {
  assert.equal(parseOneOf('b', ['a', 'b'], 'a'), 'b')
  assert.equal(parseOneOf('zzz', ['a', 'b'], 'a'), 'a')
})

test('withQueryValue: 기본값이면 키를 지운다', () => {
  assert.deepEqual(withQueryValue({ page: '2', q: 'x' }, 'page', '0', '0'), { q: 'x' })
  assert.deepEqual(withQueryValue({ q: 'x' }, 'q', '', ''), {})
})

test('withQueryValue: 값이 있으면 쓰고 다른 쿼리는 둔다', () => {
  assert.deepEqual(withQueryValue({ tab: 'applications' }, 'status', 'APPLIED', ''), {
    tab: 'applications',
    status: 'APPLIED',
  })
})

test('withQueryValue: resetKeys 는 값이 바뀔 때 함께 지운다', () => {
  assert.deepEqual(withQueryValue({ page: '3', status: 'A' }, 'status', 'B', '', ['page']), {
    status: 'B',
  })
})

test('withQueryValue: 원래 쿼리를 바꾸지 않는다', () => {
  const q = { page: '2' }
  withQueryValue(q, 'page', '0', '0')
  assert.deepEqual(q, { page: '2' })
})

const patch = (key, serialized, resetKeys = [], fallbackSerialized = '') => ({
  key,
  serialized,
  fallbackSerialized,
  resetKeys,
})

test('applyQueryPatches: 같은 틱의 두 키 변경이 한 쿼리에 모두 남는다(상태 필터 + 쪽 리셋)', () => {
  const query = { status: 'APPLIED', appPage: '3', tab: 'applications' }
  // 상태를 바꾸면 appPage 가 지워지고, 이어서 쪽 번호 0 이 쓰인다(기본값이라 키 없음)
  const next = applyQueryPatches(query, [
    patch('status', 'PASSED', ['appPage']),
    patch('appPage', '0', [], '0'),
  ])
  assert.deepEqual(next, { status: 'PASSED', tab: 'applications' })
})

test('applyQueryPatches: 뒤 값이 앞 값을 덮고, 빈 값은 키를 지운다', () => {
  assert.deepEqual(applyQueryPatches({}, [patch('q', 'a'), patch('q', 'b')]), { q: 'b' })
  assert.deepEqual(applyQueryPatches({ q: 'a', page: '2' }, [patch('q', '')]), { page: '2' })
  assert.deepEqual(applyQueryPatches({ q: 'a' }, []), { q: 'a' })
})

test('applyQueryPatches: 원래 쿼리를 바꾸지 않는다', () => {
  const query = { q: 'a' }
  applyQueryPatches(query, [patch('q', 'b')])
  assert.deepEqual(query, { q: 'a' })
})
