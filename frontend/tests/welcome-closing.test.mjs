import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { isRevealed, reachedStage } from '../src/features/welcome/closing/stage.ts'
import {
  FINALE_LEAD,
  FINALE_VH,
  HOOK_HINT,
  HOOK_LEAD,
  HOOK_LINES,
  HOOK_SUB,
  HOOK_VH,
  finaleCta,
  finaleDissolve,
  hookLine,
  rangeProgress,
  sectionProgress,
} from '../src/features/welcome/closing/progress.ts'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
const VH = 800
const steps = (n) => Array.from({ length: n + 1 }, (_, i) => i / n)
// 문장·카드가 화면 아래에서 위로 올라오는 모습: top 이 vh 보다 크면 아직 화면 아래다.
const at = (top, ratio = 0.7) => ({ top, at: ratio })

// ── 미리보기 카드 단계(가역) ──

test('아직 아무것도 도달하지 않았으면 0단계다', () => {
  assert.equal(reachedStage([at(1200), at(1900), at(2500)], VH), 0)
  assert.equal(reachedStage([], VH), 0)
})

test('윗변이 기준선(vh x at) 위로 올라오면 그 단계에 도달한다', () => {
  assert.equal(reachedStage([at(500), at(1500), at(2300)], VH), 1)
  assert.equal(reachedStage([at(-100), at(559), at(2300)], VH), 2)
  assert.equal(reachedStage([at(-100), at(561), at(2300)], VH), 1)
})

test('빠른 점프: 맨 아래로 한 번에 가도 이전 단계가 모두 표시 완료가 된다', () => {
  const stage = reachedStage([at(-2400), at(-1700), at(-900)], VH)
  assert.equal(stage, 3)
  for (let n = 1; n <= 3; n += 1) assert.ok(isRevealed(stage, n))
})

test('가역: 위로 되돌려 카드가 기준선 아래로 내려가면 단계가 줄어 다시 사라진다', () => {
  // 내려갈 때: 카드 3장이 모두 도달
  const down = reachedStage([at(300, 0.86), at(300, 0.86), at(300, 0.86)], VH)
  assert.equal(down, 3)
  // 올릴 때: 카드가 화면 아래(기준선 아래)로 돌아가면 0단계 — 예전 구현(최댓값 보존)은 3 으로 남았다
  const up = reachedStage([at(900, 0.86), at(900, 0.86), at(900, 0.86)], VH)
  assert.equal(up, 0)
  // 같은 위치면 어떤 경로로 왔든 같은 값
  const sample = (top) => reachedStage([at(top, 0.86), at(top + 50, 0.86), at(top + 100, 0.86)], VH)
  const forward = Array.from({ length: 41 }, (_, i) => sample(1200 - i * 30))
  assert.deepEqual(
    forward,
    Array.from({ length: 41 }, (_, i) => sample(1200 - i * 30)),
  )
  for (let i = 1; i < forward.length; i += 1) assert.ok(forward[i] >= forward[i - 1])
})

test('중간 단계가 기준선 아래여도 더 뒤 요소가 도달했으면 그 단계까지 올린다', () => {
  assert.equal(reachedStage([at(900), at(300)], VH), 2)
})

test('단계별 기준선(at)을 따로 줄 수 있다', () => {
  assert.equal(reachedStage([at(600, 0.66)], VH), 0)
  assert.equal(reachedStage([at(600, 0.86)], VH), 1)
})

test('isRevealed: 현재 단계 이하만 표시한다', () => {
  assert.equal(isRevealed(2, 2), true)
  assert.equal(isRevealed(2, 3), false)
})

// ── 진행도 기본 함수 ──

test('rangeProgress: 구간 앞은 0, 뒤는 1, 안에서는 단조 증가한다', () => {
  assert.equal(rangeProgress(0, [0.2, 0.4]), 0)
  assert.equal(rangeProgress(1, [0.2, 0.4]), 1)
  let prev = -1
  for (const p of steps(100)) {
    const v = rangeProgress(p, [0.2, 0.4])
    assert.ok(v >= prev)
    prev = v
  }
  // 음수 시작 구간: p=0 에서 이미 1 이다(열자마자 보이는 문장용)
  assert.equal(rangeProgress(0, [-0.08, 0]), 1)
})

test('sectionProgress: 맨 위 고정 시작에서 0, 마지막 한 화면이 고정된 채 끝나면 1, 단조 증가', () => {
  const height = (HOOK_VH / 100) * VH
  assert.equal(sectionProgress(0, height, VH, 0), 0)
  assert.equal(sectionProgress(-(height - VH), height, VH, 0), 1)
  assert.equal(sectionProgress(500, height, VH, 0), 0)
  assert.equal(sectionProgress(-99999, height, VH, 0), 1)
  let prev = -1
  for (let top = VH; top >= -(height - VH); top -= 40) {
    const v = sectionProgress(top, height, VH, 0.5)
    assert.ok(v >= prev)
    prev = v
  }
  // lead: 윗변이 화면 높이 x lead 에 오면 0
  assert.equal(sectionProgress(0.7 * VH, 2000, VH, 0.7), 0)
  assert.equal(sectionProgress(0, 0, VH, 0), 0)
})

// ── 첫 페이지: 후크 문장 ──

test('후크: 열자마자(p=0) 첫 두 줄이 보이고 뒤 문장과 보조 문구는 숨어 있다', () => {
  assert.equal(HOOK_LEAD, 0)
  for (const i of [0, 1]) assert.equal(hookLine(0, HOOK_LINES[i]).alpha, 1)
  for (const i of [2, 3, 4]) assert.equal(hookLine(0, HOOK_LINES[i]).alpha, 0)
  assert.equal(hookLine(0, HOOK_HINT).alpha, 1)
  assert.ok(HOOK_VH >= 300 && HOOK_VH <= 360)
})

test('후크: 질문이 사라진 뒤에 제안이 나오고(겹치지 않음), 끝에서는 제안과 보조 문구만 남는다', () => {
  for (const p of steps(400)) {
    const q = Math.min(hookLine(p, HOOK_LINES[0]).alpha, hookLine(p, HOOK_LINES[2]).alpha)
    assert.ok(q < 0.35, `p=${p} 에서 두 막이 함께 진하다`)
  }
  assert.equal(hookLine(1, HOOK_LINES[0]).alpha, 0)
  assert.equal(hookLine(1, HOOK_LINES[1]).alpha, 0)
  for (const i of [2, 3, 4]) assert.equal(hookLine(1, HOOK_LINES[i]).alpha, 1)
  assert.equal(hookLine(1, HOOK_HINT).alpha, 0)
  // 제안 문구가 모두 나온 뒤 정지 구간이 있다
  assert.ok(
    steps(100).filter((p) => HOOK_LINES.every((l, i) => i < 2 || hookLine(p, l).alpha === 1))
      .length >= 20,
  )
})

test('후크: 각 줄의 위치는 아래(1) → 제자리(0) → 위(-1)로만 움직이고 알파는 0~1 이다', () => {
  for (const line of [...HOOK_LINES, HOOK_HINT]) {
    let prevY = 2
    for (const p of steps(300)) {
      const s = hookLine(p, line)
      assert.ok(s.alpha >= 0 && s.alpha <= 1)
      assert.ok(s.y >= -1 - 1e-9 && s.y <= 1 + 1e-9)
      assert.ok(s.y <= prevY + 1e-9)
      prevY = s.y
    }
  }
})

test('후크 되감기: 같은 p 는 어떤 경로로 와도 같은 모양이고, 올리면 방금 나온 문장이 사라진다', () => {
  const sample = (p) => JSON.stringify([...HOOK_LINES, HOOK_HINT].map((l) => hookLine(p, l)))
  const forward = steps(100).map(sample)
  const backward = steps(100).reverse().map(sample).reverse()
  assert.deepEqual(forward, backward)
  // 제안 문구가 다 나온 p=0.7 에서 되감아 p=0.2 로 오면 제안은 없고 질문이 보인다
  assert.equal(hookLine(0.7, HOOK_LINES[3]).alpha, 1)
  assert.equal(hookLine(0.2, HOOK_LINES[3]).alpha, 0)
  assert.equal(hookLine(0.2, HOOK_LINES[0]).alpha, 1)
})

// ── 마지막 페이지: 입자 분해 마무리 ──

test('마무리: 처음에는 흩어져 있고 스크롤하면 모여 글자가 되며, 진행도가 줄면 다시 흩어진다', () => {
  assert.ok(FINALE_VH >= 200)
  assert.equal(finaleDissolve(0), 1)
  assert.equal(finaleDissolve(1), 0)
  let prev = 2
  for (const q of steps(200)) {
    const d = finaleDissolve(q)
    assert.ok(d <= prev + 1e-12 && d >= 0 && d <= 1)
    prev = d
  }
  assert.ok(finaleDissolve(0.2) > finaleDissolve(0.4))
  assert.ok(finaleDissolve(0.8) === 0)
})

test('마무리: CTA 는 글자가 완성된 뒤에 나오고, 위로 올리면 먼저 사라진다', () => {
  assert.equal(finaleCta(0), 0)
  assert.equal(finaleCta(1), 1)
  for (const q of steps(200)) {
    if (finaleDissolve(q) > 0.05) assert.equal(finaleCta(q), 0)
  }
  let prev = -1
  for (const q of steps(200)) {
    const v = finaleCta(q)
    assert.ok(v >= prev - 1e-12)
    prev = v
  }
  assert.ok(FINALE_LEAD > 0 && FINALE_LEAD < 1)
})

// ── 구성: 순서·가역 구현 ──

test('페이지 순서: 후크 → 1·2·3 카드 → 히어로 → 선언문 → 챕터 → 실린더 → 마무리', () => {
  const src = read('../src/views/landing/WelcomeView.vue')
  const order = [
    '<HookLines />',
    '<WelcomePreview />',
    '<WelcomeHero />',
    '<WelcomeManifesto />',
    '<ChaptersSection />',
    '<WelcomeCylinder />',
    '<WelcomeClosing />',
  ]
  const idx = order.map((s) => src.indexOf(s))
  idx.forEach((i) => assert.ok(i > 0))
  for (let i = 1; i < idx.length; i += 1) assert.ok(idx[i] > idx[i - 1])
})

test('마무리에는 후크 문장·미리보기 카드가 없고(중복 없음) FITROUTE 입자 분해와 CTA 만 있다', () => {
  const closing = read('../src/features/welcome/components/WelcomeClosing.vue')
  assert.ok(!closing.includes('<HookLines'))
  assert.ok(!closing.includes('<FlowPreview'))
  assert.ok(!closing.includes('useRevealStage'))
  assert.match(closing, /<ParticleFinale/)
  const finale = read('../src/features/welcome/closing/ParticleFinale.vue')
  assert.match(finale, /useParticleWord\(canvas, \{ text: 'FITROUTE'/)
  assert.match(finale, /내 경험으로 시작하기/)
  assert.match(finale, /name: 'Signup'/)
  // 헤더 Start 내비 앵커는 마무리에 있다
  assert.match(finale, /id="start"/)
  const preview = read('../src/features/welcome/components/WelcomePreview.vue')
  assert.match(preview, /<FlowPreview/)
  assert.match(preview, /useRevealStage/)
})

test('일회성 표시가 없다: 최댓값 보존·관찰 중단 코드가 남아 있지 않다', () => {
  const stage = read('../src/features/welcome/closing/stage.ts')
  assert.ok(!stage.includes('advanceStage'))
  const reveal = read('../src/features/welcome/closing/useRevealStage.ts')
  assert.ok(!reveal.includes('advanceStage'))
  assert.ok(!/stop\?\.\(\)\s*\n\s*stop = null/.test(reveal))
})

test('입자 분해 글자: 동작 줄이기에서는 dissolve 를 읽지 않고 항상 완성된 글자를 그린다', () => {
  const src = read('../src/features/welcome/composables/useParticleWord.ts')
  assert.match(src, /reduced \? 0 :/)
})

test('첫 화면 부제는 질문과 함께 보이고 함께 사라지며, 히어로 문구는 "가장 잘 맞는"을 단정하지 않는다', () => {
  assert.equal(hookLine(0, HOOK_SUB).alpha, 1)
  assert.equal(hookLine(1, HOOK_SUB).alpha, 0)
  const hook = read('../src/features/welcome/closing/HookLines.vue')
  assert.match(hook, /공공데이터\(NCS\)와 생성형 AI/)
  const hero = read('../src/features/welcome/components/WelcomeHero.vue')
  assert.ok(!hero.includes('가장 잘 맞는'))
  assert.ok(!hero.includes('제안합니다'))
  assert.match(hero, /이유와 함께/)
  const finale = read('../src/features/welcome/closing/ParticleFinale.vue')
  assert.match(finale, /한국산업인력공단 NCS/)
  assert.match(finale, /AI는 설명만 해요/)
})
