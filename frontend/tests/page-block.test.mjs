import assert from 'node:assert/strict'
import test from 'node:test'
import { pageBlock } from '../src/utils/pageBlock.ts'

test('pageBlock: 5개씩 묶고 화살표는 이웃 묶음으로 간다', () => {
  assert.deepEqual(pageBlock(0, 12), { pages: [0, 1, 2, 3, 4], prev: null, next: 5 })
  assert.deepEqual(pageBlock(4, 12), { pages: [0, 1, 2, 3, 4], prev: null, next: 5 })
  assert.deepEqual(pageBlock(6, 12), { pages: [5, 6, 7, 8, 9], prev: 4, next: 10 })
  assert.deepEqual(pageBlock(11, 12), { pages: [10, 11], prev: 9, next: null })
})

test('pageBlock: 쪽이 5개 이하이거나 없으면 화살표가 꺼진다', () => {
  assert.deepEqual(pageBlock(2, 3), { pages: [0, 1, 2], prev: null, next: null })
  assert.deepEqual(pageBlock(0, 0), { pages: [], prev: null, next: null })
})

test('pageBlock: 범위를 벗어난 쪽은 가까운 끝으로 본다', () => {
  assert.deepEqual(pageBlock(99, 7).pages, [5, 6])
  assert.deepEqual(pageBlock(-1, 7).pages, [0, 1, 2, 3, 4])
})
