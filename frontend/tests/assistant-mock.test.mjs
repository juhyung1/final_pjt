import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { createMemoryHistory, createRouter } from 'vue-router'
import {
  FALLBACK_REPLY,
  SUGGESTED_QUESTIONS,
  detectIntent,
  mockReply,
} from '../src/features/assistant/assistantMock.ts'

// 화면(.vue)은 노드에서 불러올 수 없어서, router/index.ts 와 scheduleRoutes.ts 소스에서 `path: '...'` 를 읽어
// 빈 컴포넌트 라우트로 다시 만든 뒤 근거 칩의 경로가 실제로 있는지 확인한다.
const stub = { render: () => null }
const routerSource = ['../src/router/index.ts', '../src/router/scheduleRoutes.ts']
  .map((file) => readFileSync(new URL(file, import.meta.url), 'utf8'))
  .join(' ')
// 아무 경로나 받는 catch-all(/:pathMatch)은 뺀다. 넣으면 없는 경로도 "있다"고 나온다.
const appPaths = [...routerSource.matchAll(/path:\s*'(\/[^']*)'/g)]
  .map((m) => m[1])
  .filter((path) => !path.includes('pathMatch'))
const router = createRouter({
  history: createMemoryHistory(),
  routes: appPaths.map((path) => ({ path, component: stub })),
})

test('질문의 키워드로 의도를 고른다', () => {
  assert.equal(detectIntent('직무 분석은 어떻게 해요?'), 'analysis')
  assert.equal(detectIntent('내 공백 역량은?'), 'analysis')
  assert.equal(detectIntent('경험은 어디에 기록해요?'), 'record')
  assert.equal(detectIntent('실험 추천해 줘'), 'experiment')
  assert.equal(detectIntent('자소서 첨삭 받고 싶어요'), 'posting')
  assert.equal(detectIntent('이번 주 마감 공고'), 'schedule')
  assert.equal(detectIntent('멘토에게 공유하려면?'), 'team')
})

test('맞는 키워드가 없으면 의도가 없고 안내 한 줄만 돌아온다', () => {
  assert.equal(detectIntent('오늘 날씨 어때?'), null)
  assert.equal(detectIntent('   '), null)
  const reply = mockReply('오늘 날씨 어때?')
  assert.equal(reply, FALLBACK_REPLY)
  assert.match(reply.text, /사용법 질문만/)
  assert.deepEqual(reply.sources, [])
})

test('추천 질문은 모두 의도에 맞고 근거 링크가 있다', () => {
  for (const question of SUGGESTED_QUESTIONS) {
    assert.notEqual(detectIntent(question), null, question)
    assert.ok(mockReply(question).sources.length > 0, question)
  }
})

test('답에는 숫자와 고유명사 같은 가짜 사실이 없다', () => {
  const questions = [...SUGGESTED_QUESTIONS, '일정', '자소서', '팀', '모르는 질문']
  for (const question of questions) {
    const { text } = mockReply(question)
    assert.doesNotMatch(text, /\d|「|모노랩|파인워크/, text)
  }
})

test('근거 칩은 존재하지 않는 경로를 걸러낸다(검사 자체가 헛돌지 않는지)', () => {
  assert.equal(router.resolve('/no-such-page').matched.length, 0)
})

test('근거 칩의 to 는 라우터에 실제로 있는 경로이고 글자 칩은 없다', () => {
  const questions = ['분석', '경험 기록', '실험', '공고', '일정', '팀 공유']
  for (const question of questions) {
    const { sources } = mockReply(question)
    assert.ok(sources.length > 0, question)
    for (const source of sources) {
      assert.ok(source.label)
      assert.equal(typeof source.to, 'string')
      assert.ok(router.resolve(source.to).matched.length > 0, `${source.to} 경로 없음`)
    }
  }
})
