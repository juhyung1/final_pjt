import assert from 'node:assert/strict'
import test from 'node:test'
import { canScrollTo, scrollPlan } from '../src/utils/scrollRestore.ts'

test('canScrollTo: 문서가 목표 위치까지 길어졌는지 본다', () => {
  assert.equal(canScrollTo(3000, 800, 2000), true)
  assert.equal(canScrollTo(1000, 800, 2000), false)
  assert.equal(canScrollTo(2800, 800, 2000), true)
  assert.equal(canScrollTo(2799, 800, 2000), false)
})

test('scrollPlan: 뒤로 가기는 저장된 위치로 돌아간다', () => {
  assert.equal(scrollPlan('/postings', '/postings/1', '', true), 'restore')
})

test('scrollPlan: 해시가 있으면 그 요소로 간다', () => {
  assert.equal(scrollPlan('/welcome', '/', '#how', false), 'hash')
})

test('scrollPlan: 같은 화면에서 쿼리만 바뀌면 스크롤을 유지한다', () => {
  assert.equal(scrollPlan('/postings', '/postings', '', false), 'keep')
})

test('scrollPlan: 새 화면은 맨 위로 간다', () => {
  assert.equal(scrollPlan('/postings/1', '/postings', '', false), 'top')
})
