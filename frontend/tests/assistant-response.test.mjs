import assert from 'node:assert/strict'
import test from 'node:test'
import {
  assistantReply,
  assistantJobId,
  withoutAssistantJobId,
} from '../src/features/assistant/assistantResponse.ts'

test('알림의 작업 id는 양의 안전한 정수만 허용한다', () => {
  assert.equal(assistantJobId('123'), 123)
  for (const value of [null, ['1'], '0', '-1', '1.2', '1e3', '9007199254740992']) {
    assert.equal(assistantJobId(value), null)
  }
})

const source = { label: '경험 안내', text: '저장한 경험을 분석에 사용해요.', to: '/experiences' }

test('서버의 답변·원문·내부 링크를 보여 준다', () => {
  assert.deepEqual(assistantReply({ status: 'ANSWERED', text: '안내', sources: [source] }), {
    text: '안내',
    sources: [source],
  })
})
test('외부·실행 URL·다른 내부 경로는 근거 링크로 받지 않는다', () => {
  for (const to of [
    'https://evil.example',
    'javascript:alert(1)',
    '//evil.example',
    '/admin/users',
    '/jobs/1?redirect=https://evil.example',
  ]) {
    assert.equal(
      assistantReply({ status: 'ANSWERED', text: '안내', sources: [{ ...source, to }] }),
      null,
    )
  }
})
test('답변에 근거가 없거나 응답 모양이 잘못되면 가짜 답을 채우지 않는다', () => {
  for (const value of [
    null,
    {},
    { status: 'ANSWERED', text: '안내', sources: [] },
    { status: 'DONE', text: '안내', sources: [source] },
  ]) {
    assert.equal(assistantReply(value), null)
  }
})
test('범위 밖·근거 부족 안내는 근거 없이 보여 줄 수 있다', () => {
  for (const status of ['OUT_OF_SCOPE', 'INSUFFICIENT_EVIDENCE']) {
    assert.deepEqual(assistantReply({ status, text: '확인할 수 없어요.', sources: [] }), {
      text: '확인할 수 없어요.',
      sources: [],
    })
  }
})

test('처리한 알림 쿼리만 지우고 다른 쿼리는 남긴다', () => {
  const query = { assistantJobId: '12', tab: 'a' }
  const rest = withoutAssistantJobId(query)
  assert.deepEqual(rest, { tab: 'a' })
  assert.equal(query.assistantJobId, '12')
  assert.deepEqual(withoutAssistantJobId({}), {})
})
