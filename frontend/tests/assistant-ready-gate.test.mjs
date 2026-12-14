import assert from 'node:assert/strict'
import test from 'node:test'
import {
  ASSISTANT_READY,
  canSendQuestion,
  recheckOutcome,
  isReplyingStatus,
  shouldStopWaitingOnClose,
} from '../src/features/assistant/assistantConfig.ts'

test('설정을 받기 전에는 요청을 허용하지 않는다', () => {
  assert.equal(ASSISTANT_READY, false)
  assert.equal(canSendQuestion('직무 질문', false), false)
})
test('서버 비활성·응답 중이면 새 질문을 보내지 않는다', () => {
  assert.equal(canSendQuestion('직무 질문', false, false), false)
  assert.equal(canSendQuestion('직무 질문', true, true), false)
})
test('공백 질문과 500자 초과 질문을 거절한다', () => {
  for (const value of ['', '   ', '가'.repeat(501)])
    assert.equal(canSendQuestion(value, false, true), false)
})
test('활성화됐고 응답 중이 아니면 1~500자 질문을 받는다', () => {
  assert.equal(canSendQuestion('가', false, true), true)
  assert.equal(canSendQuestion('가'.repeat(500), false, true), true)
})
test('패널을 열 때 켜진 것을 확인하면 입력을 열고, 첫 안내만 있으면 안내를 새로 쓴다', () => {
  assert.deepEqual(recheckOutcome(true, false, 1), { enabled: true, greeting: true })
})
test('대화가 시작된 뒤에는 켜짐 여부만 바꾸고 말풍선을 지우지 않는다', () => {
  assert.deepEqual(recheckOutcome(true, false, 3), { enabled: true, greeting: false })
  assert.deepEqual(recheckOutcome(false, true, 2), { enabled: false, greeting: false })
})
test('바뀐 게 없거나 확인에 실패하면 현재 상태를 그대로 둔다', () => {
  assert.equal(recheckOutcome(true, true, 1), null)
  assert.equal(recheckOutcome(null, true, 1), null)
  assert.equal(recheckOutcome(null, false, 1), null)
})
test('답을 기다리는 중에 닫으면 기다리기를 멈추고, 끝난 뒤에는 건드리지 않는다', () => {
  for (const status of ['pending', 'running']) {
    assert.equal(isReplyingStatus(status), true)
    assert.equal(shouldStopWaitingOnClose(status), true)
  }
  for (const status of ['idle', 'succeeded', 'failed', 'timeout'])
    assert.equal(shouldStopWaitingOnClose(status), false)
})
