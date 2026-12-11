import assert from 'node:assert/strict'
import test from 'node:test'
import { aiErrorMessage, aiFailureChip, canRetryAiError } from '../src/utils/aiErrorMessage.ts'

test('AI_INVALID_OUTPUT: feature 가 없으면 공통 문구, 있으면 더 구체적인 문구', () => {
  const generic = aiErrorMessage('AI_INVALID_OUTPUT', undefined, '서버 문구')
  assert.match(generic, /형식에 맞지 않아/)
  assert.doesNotMatch(generic, /근거 확인/)
  assert.match(aiErrorMessage('AI_INVALID_OUTPUT', 'COVER_REVIEW'), /첨삭 결과를 정리하지 못했어요/)
  assert.match(aiErrorMessage('AI_INVALID_OUTPUT', 'RETRO'), /회고/)
  assert.match(aiErrorMessage('AI_INVALID_OUTPUT', 'EXPERIMENT'), /실험/)
  assert.match(aiErrorMessage('AI_INVALID_OUTPUT', 'SKILL_TAG'), /역량/)
})

test('AI_INVALID_OUTPUT: 모든 feature 가 서로 다른 문구이고 기술 용어가 없다', () => {
  const features = [
    'BRIEFING',
    'EXPERIMENT',
    'RETRO',
    'POSTING_HELPER',
    'COVER_DRAFT',
    'COVER_REVIEW',
    'SKILL_TAG',
    'JOB_COMPARE',
    'EXTRACT',
  ]
  const messages = features.map((f) => aiErrorMessage('AI_INVALID_OUTPUT', f))
  assert.equal(new Set(messages).size, features.length)
  for (const m of messages) assert.doesNotMatch(m, /검증|validator|근거 확인/)
})

test('서버가 보내는 나머지 AI 오류 코드는 쉬운 문구로 바뀐다', () => {
  assert.match(aiErrorMessage('AI_UNAVAILABLE', 'BRIEFING'), /다시 시도/)
  assert.match(aiErrorMessage('AI_NOT_CONFIGURED', 'BRIEFING'), /쓸 수 없어요/)
  assert.match(aiErrorMessage('AI_BUSY', 'BRIEFING'), /사람이 많아요/)
  assert.match(aiErrorMessage('AI_JOB_FAILED', 'BRIEFING'), /한 번 더/)
  assert.match(aiErrorMessage('AI_TIMEOUT', 'BRIEFING'), /늦어지고/)
  assert.match(aiErrorMessage('NETWORK_ERROR', 'RETRO'), /인터넷 연결/)
})

test('한도 초과는 서버 문구를 그대로 쓰고, 없으면 기본 문구', () => {
  const server = '오늘 AI 요청 한도(20회)를 다 썼어요. 점수와 근거는 계속 볼 수 있어요.'
  assert.equal(aiErrorMessage('AI_RATE_LIMITED', 'BRIEFING', server), server)
  assert.match(aiErrorMessage('AI_RATE_LIMITED', 'BRIEFING', ''), /내일 다시/)
})

test('모르는 코드는 서버 문구를 그대로 쓰고, 문구도 없으면 기본 실패 문구', () => {
  assert.equal(
    aiErrorMessage('POSTING_NOT_FOUND', 'POSTING_HELPER', '공고를 찾을 수 없어요.'),
    '공고를 찾을 수 없어요.',
  )
  assert.equal(aiErrorMessage('toString', 'BRIEFING', '서버 문구'), '서버 문구')
  assert.match(aiErrorMessage('UNKNOWN_CODE', undefined, undefined), /결과를 만들지 못했어요/)
  assert.match(aiErrorMessage(undefined, undefined, undefined), /결과를 만들지 못했어요/)
})

test('직무 비교: 접수 단계 오류는 서버 문구를 우선하고, 없으면 쉬운 기본 문구', () => {
  for (const code of ['JOB_COMPARE_INVALID', 'JOB_ROLE_NOT_FOUND', 'JOB_COMPARE_EVIDENCE_EMPTY']) {
    assert.equal(aiErrorMessage(code, 'JOB_COMPARE', '서버가 준 이유'), '서버가 준 이유')
    const fallback = aiErrorMessage(code, 'JOB_COMPARE')
    assert.ok(fallback.length > 0)
    assert.doesNotMatch(fallback, /JOB_|undefined|검증|validator/)
  }
  assert.match(aiErrorMessage('JOB_COMPARE_INVALID', 'JOB_COMPARE'), /서로 다른 직무/)
  assert.match(aiErrorMessage('JOB_COMPARE_EVIDENCE_EMPTY', 'JOB_COMPARE'), /근거가 없는 직무/)
  assert.match(aiErrorMessage('JOB_ROLE_NOT_FOUND', 'JOB_COMPARE'), /찾지 못했어요/)
})

test('직무 비교: AI_INVALID_OUTPUT 은 직무 비교 문구, 한도 초과는 서버 문구', () => {
  assert.match(aiErrorMessage('AI_INVALID_OUTPUT', 'JOB_COMPARE'), /직무 비교/)
  assert.match(
    aiErrorMessage('AI_RATE_LIMITED', 'JOB_COMPARE', '오늘 AI 요청 한도(20회)를 다 썼어요.'),
    /20회/,
  )
})

test('canRetryAiError: 하루 한도 429 는 다시 시도를 숨기고, 형식 오류·네트워크 오류는 보인다', () => {
  assert.equal(canRetryAiError({ code: 'AI_RATE_LIMITED' }), false)
  assert.equal(canRetryAiError({ code: 'AI_RATE_LIMITED', status: 429 }), false)
  assert.equal(canRetryAiError({ code: 'SOMETHING', status: 429 }), false)
  assert.equal(canRetryAiError({ code: 'AI_INVALID_OUTPUT' }), true)
  assert.equal(canRetryAiError({ code: 'NETWORK_ERROR' }), true)
  assert.equal(canRetryAiError({ code: 'AI_UNAVAILABLE', status: 503 }), true)
  assert.equal(canRetryAiError(null), true)
  assert.equal(canRetryAiError(undefined), true)
})

test('429 문구는 서버 문구를 그대로 쓴다', () => {
  assert.equal(
    aiErrorMessage('AI_RATE_LIMITED', 'JOB_COMPARE', '내일 다시 요청할 수 있어요.'),
    '내일 다시 요청할 수 있어요.',
  )
})

test('AiStatus: 하단 재시도 안내는 [다시 시도] 버튼과 같은 조건(canRetry)으로 보인다', async () => {
  const { readFileSync } = await import('node:fs')
  const src = readFileSync(new URL('../src/components/ai/AiStatus.vue', import.meta.url), 'utf8')
  assert.match(src, /<BaseButton v-if="view\.canRetry"[^>]*>\s*다시 시도/)
  assert.match(src, /<p v-if="view\?\.retry && view\?\.canRetry"/)
  // 429 는 숨기고, 실패·네트워크·시간 초과는 보인다
  assert.equal(canRetryAiError({ code: 'AI_RATE_LIMITED', status: 429 }), false)
  assert.equal(canRetryAiError({ code: 'AI_INVALID_OUTPUT', status: 200 }), true)
  assert.equal(canRetryAiError({ code: 'NETWORK_ERROR' }), true)
  assert.equal(canRetryAiError(null), true)
})

test('실패 칩은 실제 상태를 말한다: 한도 초과·잠시 후 다시·준비 중은 경고색, 나머지는 실패', () => {
  assert.deepEqual(aiFailureChip('AI_RATE_LIMITED'), { label: '한도 초과', tone: 'warning' })
  assert.deepEqual(aiFailureChip(undefined, 429), { label: '한도 초과', tone: 'warning' })
  for (const code of ['AI_UNAVAILABLE', 'AI_BUSY', 'NETWORK_ERROR']) {
    assert.deepEqual(aiFailureChip(code), { label: '잠시 후 다시', tone: 'warning' })
  }
  assert.deepEqual(aiFailureChip('AI_NOT_CONFIGURED'), { label: '준비 중', tone: 'warning' })
  for (const code of ['AI_INVALID_OUTPUT', 'AI_JOB_FAILED', 'UNKNOWN_CODE', undefined]) {
    assert.deepEqual(aiFailureChip(code), { label: '실패', tone: 'danger' })
  }
})

test('화면 문구는 서버 문구와 같은 "잠시 후" 로 통일한다', () => {
  for (const code of ['AI_UNAVAILABLE', 'AI_BUSY', 'AI_TIMEOUT']) {
    assert.doesNotMatch(aiErrorMessage(code, 'BRIEFING'), /잠시 뒤/)
    assert.match(aiErrorMessage(code, 'BRIEFING'), /잠시 후/)
  }
})
