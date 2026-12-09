import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  ASSISTANT_NOT_READY_REASON,
  ASSISTANT_READY,
  canSendQuestion,
} from '../src/features/assistant/assistantConfig.ts'

// 서버 대화 API 가 생기기 전에는 mock 답이 화면에서 불리면 안 된다. 켜기 스위치(ASSISTANT_READY)와 그 스위치를 쓰는 곳을 확인한다.
// 화면(.vue)은 노드에서 불러올 수 없어서 소스 글자를 읽어 확인한다(layout-scroll-padding.test.mjs 와 같은 방식).
const src = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
const panel = src('../src/features/assistant/components/AssistantPanel.vue')
const composable = src('../src/features/assistant/composables/useAssistant.ts')
const widget = src('../src/features/assistant/components/AssistantWidget.vue')
const bubble = src('../src/features/assistant/components/AssistantBubble.vue')

test('챗봇 켜기 스위치는 서버 API 가 생길 때까지 꺼져 있다', () => {
  assert.equal(ASSISTANT_READY, false)
  assert.match(ASSISTANT_NOT_READY_REASON, /준비 중/)
})

test('꺼져 있으면 어떤 질문도 보낼 수 없다', () => {
  assert.equal(canSendQuestion('직무 분석은 어떻게 해요?', false), false)
  assert.equal(canSendQuestion('직무 분석은 어떻게 해요?', false, false), false)
})

test('켜져 있어도 빈 질문이거나 답을 기다리는 중이면 보낼 수 없다', () => {
  assert.equal(canSendQuestion('질문', false, true), true)
  assert.equal(canSendQuestion('   ', false, true), false)
  assert.equal(canSendQuestion('', false, true), false)
  assert.equal(canSendQuestion('질문', true, true), false)
})

test('useAssistant.send 는 mock 을 부르기 전에 게이트로 먼저 돌려보낸다', () => {
  const guard = composable.indexOf('canSendQuestion(raw, isReplying.value)')
  const call = composable.indexOf('mockReply(text)')
  assert.ok(guard > -1 && call > -1)
  assert.ok(guard < call)
  assert.match(composable, /if \(!canSendQuestion\(raw, isReplying\.value\)\) return/)
})

test('꺼져 있는 동안 첫 말풍선은 mock 인사가 아니라 준비 중 안내다', () => {
  assert.match(
    composable,
    /ASSISTANT_READY\s*\?\s*\{[^}]*GREETING\.text[^}]*\}\s*:\s*\{[^}]*ASSISTANT_NOT_READY_NOTICE/,
  )
})

test('패널의 입력칸과 보내기 버튼이 게이트로 막혀 있다', () => {
  assert.match(panel, /<input[^>]*:disabled="!ASSISTANT_READY"/s)
  assert.match(panel, /:disabled="!ASSISTANT_READY \|\| !draft\.trim\(\)"/)
  assert.match(panel, /:placeholder="ASSISTANT_READY \? '[^']+' : ASSISTANT_NOT_READY_REASON"/)
})

test('패널은 막힌 이유를 placeholder 말고 눈에 보이는 글로도 보여 준다', () => {
  assert.match(
    panel,
    /<p v-if="!ASSISTANT_READY" id="assistant-not-ready"[^>]*>\s*\{\{ ASSISTANT_NOT_READY_REASON \}\}/,
  )
  assert.match(panel, /aria-describedby="ASSISTANT_READY \? undefined : 'assistant-not-ready'"/)
})

test('추천 질문은 게이트가 꺼져 있으면 그려지지 않고, 눌러도 보내지 않는다', () => {
  assert.match(
    panel,
    /<ul v-if="ASSISTANT_READY"[^>]*>\s*<li v-for="question in SUGGESTED_QUESTIONS"/,
  )
  assert.match(panel, /:disabled="!ASSISTANT_READY \|\| isReplying"/)
})

test('폼 제출(Enter)도 게이트에서 먼저 막힌다', () => {
  assert.match(panel, /async function submit\(text: string\) \{\s*if \(!ASSISTANT_READY\) return/)
})

test('패널 밖에서는 mock 답을 부르는 곳이 없다', () => {
  for (const file of [panel, widget, bubble]) assert.doesNotMatch(file, /mockReply/)
  assert.match(composable, /mockReply\(text\)/)
})
