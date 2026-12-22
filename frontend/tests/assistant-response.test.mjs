import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { createMemoryHistory, createRouter } from 'vue-router'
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

test('거절 답의 링크는 바로가기로 구분하고, 답변의 링크는 근거 그대로다', () => {
  const sources = [{ label: '팀', text: '팀 화면', to: '/team' }]
  for (const status of ['OUT_OF_SCOPE', 'INSUFFICIENT_EVIDENCE']) {
    const guide = assistantReply({ status, text: '확인할 수 없어요.', sources })
    assert.equal(guide.isGuide, true)
    assert.deepEqual(guide.sources, sources)
  }
  const answered = assistantReply({ status: 'ANSWERED', text: '안내', sources })
  assert.equal(answered.isGuide, undefined)
})

const replyTo = (to) =>
  assistantReply({
    status: 'ANSWERED',
    text: '안내',
    sources: [{ label: '안내', text: '안내', to }],
  })
const ALLOWED = [
  '/jobs',
  '/jobs/3',
  '/postings',
  '/postings/12',
  '/analysis',
  '/experiences',
  '/experiments',
  '/team',
  '/shares',
  '/scraps',
  '/analysis/progress',
  '/jobs/compare',
  '/experiments/challenges',
  '/community',
  '/schedules',
  '/notifications',
  '/me',
  '/settings',
  '/github',
]

// 화면(.vue)은 노드에서 불러올 수 없어서 라우터 소스의 path 만 읽어 확인한다
const routerSource = ['index', 'communityRoutes', 'scheduleRoutes', 'githubRoutes']
  .map((name) => `../src/router/${name}.ts`)
  .map((path) => readFileSync(new URL(path, import.meta.url), 'utf8'))
  .join(' ')
const router = createRouter({
  history: createMemoryHistory(),
  routes: [...routerSource.matchAll(/path:\s*'(\/[^']*)'/g)]
    .map((match) => match[1])
    .filter((path) => !path.includes('pathMatch'))
    .map((path) => ({ path, component: { render: () => null } })),
})

test('허용한 화면 링크는 받고, 라우터에 실제로 있는 경로다', () => {
  for (const to of ALLOWED) {
    assert.ok(replyTo(to), to)
    assert.ok(router.resolve(to).matched.length > 0, `${to} 경로 없음`)
  }
})

test('정확히 일치하지 않는 경로는 받지 않는다', () => {
  for (const path of ALLOWED) {
    for (const to of [
      `${path}/`,
      `${path}?a=1`,
      `${path}#a`,
      `${path}/..`,
      `/${path}`,
      `${path}\n`,
    ]) {
      assert.equal(replyTo(to), null, JSON.stringify(to))
    }
  }
  for (const to of ['/team/1', '/me/password', '/github/callback', '/jobs/compare/1', '/../me'])
    assert.equal(replyTo(to), null, to)
})
