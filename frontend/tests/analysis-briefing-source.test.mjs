import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

// 소스의 '@/' 별칭을 풀기 위한 설정(vite.config.ts 와 같은 규칙)
const src = fileURLToPath(new URL('../src', import.meta.url))

test('출처 문구: 점수 기준(서버 계산·NCS·역량 사전 v1)을 말하고 공고를 점수 기준으로 말하지 않는다', async () => {
  const vite = await createServer({
    configFile: false,
    resolve: { alias: { '@': src } },
    optimizeDeps: { noDiscovery: true },
    server: { middlewareMode: true },
    appType: 'custom',
  })
  try {
    const { BRIEFING_SOURCE_NOTE } = await vite.ssrLoadModule('/src/api/analyses.ts')
    assert.match(BRIEFING_SOURCE_NOTE, /서버가 계산/)
    assert.match(BRIEFING_SOURCE_NOTE, /NCS 직무 표준/)
    assert.match(BRIEFING_SOURCE_NOTE, /역량 사전 v1/)
    // 점수는 공고 요구 역량이 아니라 경험·체크아웃으로 계산한다. 공고는 AI 해석에만 쓴다.
    assert.match(BRIEFING_SOURCE_NOTE, /경험·체크아웃/)
    assert.match(BRIEFING_SOURCE_NOTE, /공고 문장은 AI가 해석할 때만/)
    assert.doesNotMatch(BRIEFING_SOURCE_NOTE, /\n/)
  } finally {
    await vite.close()
  }
})

test('브리핑 결과는 맨 아래에 출처 한 줄을 보이고, 카드의 조회 로직은 건드리지 않는다', () => {
  const read = (name) =>
    readFileSync(new URL(`../src/components/analysis/${name}`, import.meta.url), 'utf8')
  const result = read('BriefingResult.vue')
  assert.match(result, /import \{ BRIEFING_SOURCE_NOTE \} from '@\/api\/analyses'/)
  assert.match(result, /\{\{ BRIEFING_SOURCE_NOTE \}\}/)
  // 세 칸 뒤, 루트 닫기 직전에 온다
  assert.ok(
    result.indexOf('briefing-questions') < result.indexOf('{{ BRIEFING_SOURCE_NOTE }}'),
    '출처 한 줄은 세 칸 뒤에 있어야 한다',
  )
  // 카드는 결과가 있을 때만 BriefingResult 를 그리므로 결과가 없을 때는 출처가 보이지 않는다(직무 비교와 같다).
  const card = read('BriefingCard.vue')
  assert.match(card, /<BriefingResult v-if="briefing"/)
  assert.doesNotMatch(card, /BRIEFING_SOURCE_NOTE/)
})
