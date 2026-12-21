import assert from 'node:assert/strict'
import test from 'node:test'
import {
  ASSISTANT_READY,
  canSendQuestion,
  createAvailabilityGate,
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

test('알림으로 연 결과를 읽어 오는 중에 닫으면 상태가 idle 이어도 멈춘다', () => {
  assert.equal(shouldStopWaitingOnClose('idle', true), true)
  assert.equal(shouldStopWaitingOnClose('idle', false), false)
})

test('먼저 보낸 확인이 나중에 끝나도 더 새로운 확인의 결과를 덮어쓰지 않는다', () => {
  const gate = createAvailabilityGate()
  const initial = gate.start()
  const reopen = gate.start()
  assert.equal(gate.accept(reopen, true), true)
  assert.equal(gate.accept(initial, false), false)
})
test('새 확인이 실패하면 먼저 보낸 확인의 성공 응답이 반영된다', () => {
  const gate = createAvailabilityGate()
  const initial = gate.start()
  const reopen = gate.start()
  assert.equal(gate.accept(reopen, null), false)
  assert.equal(gate.accept(initial, true), true)
})
test('계정이 바뀌면 그 전에 보낸 확인은 모두 버린다', () => {
  const gate = createAvailabilityGate()
  const old = gate.start()
  gate.reset()
  assert.equal(gate.accept(old, true), false)
  assert.equal(gate.accept(gate.start(), true), true)
})
test('같은 확인의 결과는 한 번만 순서를 앞당기고, 확인 실패는 번호를 소모하지 않는다', () => {
  const gate = createAvailabilityGate()
  const a = gate.start()
  assert.equal(gate.accept(a, null), false)
  assert.equal(gate.accept(a, false), true)
})
test('첫 확인이 늦게 끝나도 이미 시작된 대화는 지우지 않는다(말풍선 3개)', () => {
  // 패널을 연 재확인이 먼저 끝나 입력이 열리고 질문이 오갔다. 늦게 온 첫 확인은 버려지거나, 반영돼도 말풍선을 지우지 않는다.
  assert.deepEqual(recheckOutcome(true, true, 3), null)
  assert.deepEqual(recheckOutcome(false, true, 3), { enabled: false, greeting: false })
})
