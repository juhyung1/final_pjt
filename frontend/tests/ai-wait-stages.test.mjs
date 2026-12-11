import assert from 'node:assert/strict'
import test from 'node:test'
import { AI_STAGES, WAIT_ESTIMATE, stageIndexAt } from '../src/utils/aiWaitStages.ts'

test('stageIndexAt: 3초 전에는 보이지 않는다(-1)', () => {
  assert.equal(stageIndexAt(0, 3), -1)
  assert.equal(stageIndexAt(2999, 3), -1)
})

test('stageIndexAt: 3초에 첫 단계, 이후 4초마다 한 칸', () => {
  assert.equal(stageIndexAt(3000, 3), 0)
  assert.equal(stageIndexAt(6999, 3), 0)
  assert.equal(stageIndexAt(7000, 3), 1)
  assert.equal(stageIndexAt(11000, 3), 2)
})

test('stageIndexAt: 마지막 단계에서 멈추고, 단계가 없으면 -1', () => {
  assert.equal(stageIndexAt(999999, 3), 2)
  assert.equal(stageIndexAt(5000, 0), -1)
})

test('대기 문구는 진행 단계를 흉내 내지 않고 추정 시간을 알리는 한 줄이다', () => {
  for (const [name, lines] of Object.entries(AI_STAGES)) {
    assert.equal(lines.length, 1, `${name}: 한 줄만 둔다(시간으로 단계가 넘어가지 않는다)`)
    assert.ok(lines[0].includes(WAIT_ESTIMATE), `${name}: 추정 시간이 있다`)
    assert.doesNotMatch(
      lines[0],
      /읽고 있어요|비교하고 있어요|견주고 있어요/,
      `${name}: 가짜 진행 문구가 없다`,
    )
  }
})

test('문구가 한 줄이면 3초 뒤부터 계속 그 줄이 보인다', () => {
  const count = AI_STAGES.analysis.length
  assert.equal(stageIndexAt(2999, count), -1)
  assert.equal(stageIndexAt(3000, count), 0)
  assert.equal(stageIndexAt(60000, count), 0)
})
