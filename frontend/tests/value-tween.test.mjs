import assert from 'node:assert/strict'
import test from 'node:test'
import { isSameShape, isSameValues, tweenValues, zeroValues } from '../src/utils/valueTween.ts'

test('그래프 값: 처음은 이전 값, 가운데는 그 사이, 끝나면 정확히 새 값이다', () => {
  const from = [[0, 1]]
  const to = [[0.3, 0.2]]
  assert.deepEqual(tweenValues(from, to, 0, 400), from)
  const [[a, b]] = tweenValues(from, to, 100, 400)
  assert.ok(a > 0 && a < 0.3)
  assert.ok(b < 1 && b > 0.2)
  assert.deepEqual(tweenValues(from, to, 400, 400), to)
  assert.deepEqual(tweenValues(from, to, 9999, 400), to)
  assert.deepEqual(tweenValues(from, to, 0, 0), to)
})

test('축이나 선의 개수가 다르면 다른 모양이다', () => {
  assert.equal(isSameShape([[1, 2]], [[3, 4]]), true)
  assert.equal(isSameShape([[1, 2]], [[1, 2, 3]]), false)
  assert.equal(isSameShape([[1]], [[1], [1]]), false)
  assert.equal(isSameValues([[1, 2]], [[1, 2]]), true)
  assert.equal(isSameValues([[1, 2]], [[1, 3]]), false)
  assert.deepEqual(zeroValues([[1, 2], [3]]), [[0, 0], [0]])
})
