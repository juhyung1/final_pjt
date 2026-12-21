import assert from 'node:assert/strict'
import test from 'node:test'
import { createLatestSelection } from '../src/features/assistant/latestSelection.ts'

test('뒤늦게 도착한 이전 알림은 마지막 선택 결과를 덮지 않는다', async () => {
  const selection = createLatestSelection()
  const shown = []
  let finishOld
  const oldResponse = new Promise((resolve) => {
    finishOld = resolve
  })
  const oldToken = selection.start()
  const old = oldResponse.then(() => {
    if (selection.isCurrent(oldToken)) shown.push('old')
  })
  const current = selection.start()
  if (selection.isCurrent(current)) shown.push('latest')
  finishOld()
  await old
  assert.deepEqual(shown, ['latest'])
})

test('새 질문 또는 계정 전환은 대기 중 결과 열기를 무효화한다', () => {
  const selection = createLatestSelection()
  const token = selection.start()
  selection.invalidate()
  assert.equal(selection.isCurrent(token), false)
})
