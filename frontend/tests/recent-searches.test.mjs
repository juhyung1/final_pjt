import assert from 'node:assert/strict'
import test from 'node:test'
import { addRecent, parseRecent, removeRecent } from '../src/utils/recentSearches.ts'

test('addRecent: 맨 앞에 넣고 중복은 앞으로 옮기며 5개까지만 둔다', () => {
  assert.deepEqual(addRecent([], ' 백엔드 '), ['백엔드'])
  assert.deepEqual(addRecent(['a', 'b'], 'b'), ['b', 'a'])
  assert.deepEqual(addRecent(['React', 'b'], 'react'), ['react', 'b'])
  assert.deepEqual(addRecent(['a', 'b', 'c', 'd', 'e'], 'f'), ['f', 'a', 'b', 'c', 'd'])
})

test('addRecent: 빈 검색어는 넣지 않는다', () => {
  const list = ['a']
  assert.equal(addRecent(list, '   '), list)
})

test('removeRecent: 지정한 검색어만 뺀다', () => {
  assert.deepEqual(removeRecent(['a', 'b', 'c'], 'b'), ['a', 'c'])
  assert.deepEqual(removeRecent(['a'], 'x'), ['a'])
})

test('parseRecent: 깨진 값·다른 형식은 빈 배열, 문자열만 5개까지', () => {
  assert.deepEqual(parseRecent(null), [])
  assert.deepEqual(parseRecent('not json'), [])
  assert.deepEqual(parseRecent('{"a":1}'), [])
  assert.deepEqual(parseRecent('["a", 1, "", "b"]'), ['a', 'b'])
  assert.equal(parseRecent(JSON.stringify(['1', '2', '3', '4', '5', '6'])).length, 5)
})
