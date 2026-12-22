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

test('scrollPlan: #token=… 은 화면 속 위치가 아니라 요소를 찾지 않는다(비밀번호 재설정 링크)', () => {
  assert.equal(scrollPlan('/reset-password', '/', '#token=abc_-123', false), 'top')
})

test('scrollPlan: 해시가 있으면 그 요소로 간다', () => {
  assert.equal(scrollPlan('/welcome', '/', '#how', false), 'hash')
})

test('scrollPlan: 같은 화면에서 쿼리만 바뀌면 스크롤을 유지한다', () => {
  assert.equal(scrollPlan('/postings', '/postings', '', false), 'keep')
})

test('scrollPlan: 실험실의 두 탭을 오갈 때는 스크롤을 유지하고, 뒤로 가기는 복원한다', () => {
  assert.equal(scrollPlan('/experiments/challenges', '/experiments', '', false), 'keep')
  assert.equal(scrollPlan('/experiments', '/experiments/challenges', '', false), 'keep')
  assert.equal(scrollPlan('/experiments', '/experiments/challenges', '', true), 'restore')
  // 실험실 밖·상세로 오가는 이동은 그대로 맨 위다
  assert.equal(scrollPlan('/experiments/challenges/1', '/experiments/challenges', '', false), 'top')
  assert.equal(scrollPlan('/experiments', '/experiments/1', '', false), 'top')
})

test('scrollPlan: 새 화면은 맨 위로 간다', () => {
  assert.equal(scrollPlan('/postings/1', '/postings', '', false), 'top')
})

test('waitsForLeave: 같은 갈래에서 화면 컴포넌트가 바뀌는 이동만 이전 화면이 빠지길 기다린다', async () => {
  const { layoutBranch, waitsForLeave } = await import('../src/utils/scrollRestore.ts')
  const base = { isInitial: false, sameComponent: false, fromBranch: 'main', toBranch: 'main' }
  assert.equal(waitsForLeave(base), true)
  // 처음 열 때는 이전 화면이 없다(기다리면 600ms 뒤 맨 위로 끌려 올라간다)
  assert.equal(waitsForLeave({ ...base, isInitial: true }), false)
  assert.equal(waitsForLeave({ ...base, sameComponent: true }), false)
  assert.equal(waitsForLeave({ ...base, toBranch: 'bleed' }), false)
  assert.equal(waitsForLeave({ ...base, fromBranch: 'auth' }), false)
  assert.equal(layoutBranch({ layout: 'landing', bleed: true }), 'landing')
  assert.equal(layoutBranch({ layout: 'auth' }), 'auth')
  assert.equal(layoutBranch({ bleed: true }), 'bleed')
  assert.equal(layoutBranch({}), 'main')
})
