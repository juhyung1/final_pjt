import assert from 'node:assert/strict'
import test from 'node:test'
import { isRetroJobOf, retroEntry } from '../src/features/experiment/retroEntry.ts'

test('진행 중인 실험은 aiJobId 가 있어도 기존처럼 회고 입력이다', () => {
  assert.equal(retroEntry('IN_PROGRESS', ''), 'input')
  assert.equal(retroEntry('IN_PROGRESS', '31'), 'input')
})

test('완료된 실험은 aiJobId 가 있으면 결과 보기, 없으면 상세로 보낸다', () => {
  assert.equal(retroEntry('COMPLETED', '31'), 'result')
  assert.equal(retroEntry('COMPLETED', ''), 'detail')
  assert.equal(retroEntry('PLANNED', ''), 'detail')
})

test('RETRO 작업이고 결과의 실험이 같으면 이 실험의 코칭이다', () => {
  assert.equal(isRetroJobOf({ feature: 'RETRO', result: { experimentId: 4 } }, 4), true)
})

test('아직 안 끝났거나 실패한 RETRO 작업은 result 가 없어도 받아 준다', () => {
  assert.equal(isRetroJobOf({ feature: 'RETRO' }, 4), true)
  assert.equal(isRetroJobOf({ feature: 'RETRO', result: null }, 4), true)
})

test('feature 가 RETRO 가 아니거나 다른 실험의 작업이면 거절한다', () => {
  assert.equal(isRetroJobOf({ feature: 'EXPERIMENT', result: null }, 4), false)
  assert.equal(isRetroJobOf({ feature: 'BRIEFING' }, 4), false)
  assert.equal(isRetroJobOf({ result: { experimentId: 4 } }, 4), false)
  assert.equal(isRetroJobOf({ feature: 'RETRO', result: { experimentId: 5 } }, 4), false)
})
