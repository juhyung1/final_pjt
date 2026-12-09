import assert from 'node:assert/strict'
import test from 'node:test'
import { ASSISTANT_READY, canSendQuestion } from '../src/features/assistant/assistantConfig.ts'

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
