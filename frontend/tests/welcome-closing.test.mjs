import assert from 'node:assert/strict'
import test from 'node:test'
import { advanceStage, isRevealed, reachedStage } from '../src/features/welcome/closing/stage.ts'

const VH = 800
// 문장·카드가 화면 아래에서 위로 올라오는 모습: top 이 vh 보다 크면 아직 화면 아래다.
const at = (top, ratio = 0.7) => ({ top, at: ratio })

test('아직 아무것도 도달하지 않았으면 0단계다', () => {
  assert.equal(reachedStage([at(1200), at(1900), at(2500)], VH), 0)
  assert.equal(reachedStage([], VH), 0)
})

test('윗변이 기준선(vh x at) 위로 올라오면 그 단계에 도달한다', () => {
  assert.equal(reachedStage([at(500), at(1500), at(2300)], VH), 1)
  assert.equal(reachedStage([at(-100), at(559), at(2300)], VH), 2)
  assert.equal(reachedStage([at(-100), at(561), at(2300)], VH), 1)
})

test('빠른 점프: 맨 아래로 한 번에 가도 이전 단계가 모두 표시 완료가 된다', () => {
  const all = [at(-2400), at(-1700), at(-900), at(-300), at(-300), at(-300)]
  const stage = advanceStage(0, reachedStage(all, VH))
  assert.equal(stage, 6)
  for (let n = 1; n <= 6; n += 1) assert.ok(isRevealed(stage, n))
})

test('위로 되돌려도 한 번 나온 단계는 줄어들지 않는다', () => {
  let stage = advanceStage(0, 4)
  stage = advanceStage(stage, reachedStage([at(900), at(1500), at(2100)], VH))
  assert.equal(stage, 4)
})

test('중간 단계가 기준선 아래여도 더 뒤 요소가 도달했으면 그 단계까지 올린다', () => {
  assert.equal(reachedStage([at(900), at(300)], VH), 2)
})

test('단계별 기준선(at)을 따로 줄 수 있다', () => {
  assert.equal(reachedStage([at(600, 0.66)], VH), 0)
  assert.equal(reachedStage([at(600, 0.86)], VH), 1)
})

test('isRevealed: 현재 단계 이하만 표시한다', () => {
  assert.equal(isRevealed(2, 2), true)
  assert.equal(isRevealed(2, 3), false)
})
