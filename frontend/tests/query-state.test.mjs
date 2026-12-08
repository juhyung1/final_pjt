import assert from 'node:assert/strict'
import test from 'node:test'
import { parseOneOf, parsePage, queryRaw, withQueryValue } from '../src/utils/queryState.ts'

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
