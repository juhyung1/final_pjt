import assert from 'node:assert/strict'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

// 소스의 '@/' 별칭을 풀기 위한 설정(vite.config.ts 와 같은 규칙)
const src = fileURLToPath(new URL('../src', import.meta.url))
const viteOptions = {
  configFile: false,
  resolve: { alias: { '@': src } },
  optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true },
  appType: 'custom',
}

// mock 은 확장자 없는 import 를 쓰므로 vite 로 읽는다.
async function loadMock() {
  const vite = await createServer(viteOptions)
  try {
    return (await vite.ssrLoadModule('/src/api/mock/analyses.js')).latestBriefingJob
  } finally {
    await vite.close()
  }
}

test('mock: 분석의 BRIEFING 작업 중 id 가 가장 큰 것을 고른다', async () => {
  const latestBriefingJob = await loadMock()
  const jobs = [
    { id: 1, feature: 'BRIEFING', snapshotId: 44 },
    { id: 5, feature: 'BRIEFING', snapshotId: 44 },
    { id: 7, feature: 'EXPERIMENT', snapshotId: 44 },
    { id: 9, feature: 'BRIEFING', snapshotId: 45 },
  ]
  assert.equal(latestBriefingJob(jobs, 44).id, 5)
  assert.equal(latestBriefingJob(new Map(jobs.map((j) => [j.id, j])).values(), 45).id, 9)
})

test('mock: 요청한 적이 없으면 null 이다', async () => {
  const latestBriefingJob = await loadMock()
  assert.equal(latestBriefingJob([], 44), null)
  assert.equal(latestBriefingJob([{ id: 1, feature: 'EXPERIMENT', snapshotId: 44 }], 44), null)
})

// getAnalysisBriefing 은 axios 응답을 직접 만들어 돌려주는 어댑터로 시험한다(네트워크 없음).
async function withHttp(run) {
  const vite = await createServer(viteOptions)
  try {
    const { default: http } = await vite.ssrLoadModule('/src/api/http.ts')
    const { getAnalysisBriefing } = await vite.ssrLoadModule('/src/api/analyses.ts')
    await run(http, getAnalysisBriefing)
  } finally {
    await vite.close()
  }
}

const reply = (config, status, data) => ({ data, status, statusText: '', headers: {}, config })

test('204 면 null 을 돌려주고, 경로·오류 토스트 설정을 맞게 보낸다', async () => {
  await withHttp(async (http, getAnalysisBriefing) => {
    let seen = null
    http.defaults.adapter = async (config) => {
      seen = config
      return reply(config, 204, '')
    }
    assert.equal(await getAnalysisBriefing(44), null)
    assert.equal(seen.url, '/analyses/44/briefing')
    assert.equal(seen.skipErrorToast, true)
  })
})

test('SUCCEEDED·RUNNING·FAILED 작업은 서버 응답 그대로 돌려준다', async () => {
  await withHttp(async (http, getAnalysisBriefing) => {
    for (const job of [
      { id: 3, feature: 'BRIEFING', status: 'SUCCEEDED', result: { summary: '요약' } },
      { id: 4, feature: 'BRIEFING', status: 'RUNNING' },
      { id: 5, feature: 'BRIEFING', status: 'FAILED', error: { code: 'ANALYSIS_INVALIDATED' } },
    ]) {
      http.defaults.adapter = async (config) => reply(config, 200, job)
      assert.deepEqual(await getAnalysisBriefing(44), job)
    }
  })
})

test('404 같은 오류는 그대로 던진다(카드가 조용히 버튼으로 돌아간다)', async () => {
  await withHttp(async (http, getAnalysisBriefing) => {
    http.defaults.adapter = async (config) => {
      const error = new Error('not found')
      error.config = config
      error.response = reply(config, 404, { code: 'ANALYSIS_NOT_FOUND' })
      throw error
    }
    await assert.rejects(getAnalysisBriefing(44))
  })
})

// 컴포넌트를 렌더링할 도구가 없어 소스 구조로 확인한다(ai-resume-key.test.mjs 와 같은 방식).
test('카드가 사라지면 조회를 끊고 토큰을 바꿔 늦은 응답이 작업을 다시 열지 못한다 (PR #547 Codex P2)', async () => {
  const { readFileSync } = await import('node:fs')
  const card = readFileSync(new URL('../src/components/analysis/BriefingCard.vue', import.meta.url), 'utf8')
  const dispose = card.match(/onScopeDispose\(\(\) => \{([\s\S]*?)\}\)/)
  assert.ok(dispose, 'onScopeDispose 정리 함수가 있어야 한다')
  assert.match(dispose[1], /checkToken\+\+/)
  assert.match(dispose[1], /checkController\?\.abort\(\)/)
  assert.match(card, /getAnalysisBriefing\(id, controller\.signal\)/)
})
