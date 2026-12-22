import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { isRevealed, reachedStage, revealRootMargin } from '../src/features/welcome/closing/stage.ts'
import {
  FINALE_DELAY,
  FINALE_TIME,
  finaleDissolve,
  rangeProgress,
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


// ── 마무리: 시간 기반 입자 모임 ──

test('마무리: 들어온 직후엔 흩어져 있고, 시간이 지나면 글자가 되며, 단조롭게 줄어든다', () => {
  assert.equal(finaleDissolve(0), 1)
  assert.equal(finaleDissolve(FINALE_DELAY + FINALE_TIME), 0)
  assert.equal(finaleDissolve(99), 0)
  let prev = 1
  for (const t of steps(40).map((x) => x * (FINALE_DELAY + FINALE_TIME + 1))) {
    const d = finaleDissolve(t)
    assert.ok(d <= prev + 1e-9 && d >= 0 && d <= 1)
    prev = d
  }
})

// ── 구성: 순서·스크롤 의존 없음 ──

test('페이지 순서: 첫 장면(큰 글씨) → 핵심 문구 → 1·2·3 카드 → 서비스 흐름 → 도구 → 마무리', () => {
  const src = read('../src/views/landing/WelcomeView.vue')
  const order = [
    '<WelcomeHook :key="`hook-${introKey}`" />',
    '<WelcomeHero :key="`hero-${introKey}`" />',
    '<WelcomePreview />',
    '<WelcomeFlow />',
    '<WelcomeTools />',
    '<WelcomeClosing />',
  ]
  const idx = order.map((s) => src.indexOf(s))
  idx.forEach((i) => assert.ok(i > 0))
  for (let i = 1; i < idx.length; i += 1) assert.ok(idx[i] > idx[i - 1])
  // 휠 가로채기(부드러운 스크롤)와 고정 헤더 높이만큼의 위쪽 여백
  assert.ok(!src.includes('enableSmoothScroll'))
  assert.match(src, /pt-16 md:pt-20/)
})

test('스크롤 고정·스크롤 값 읽기 코드가 남아 있지 않다(sticky 구간·vh 높이 구간 없음)', () => {
  const files = [
    '../src/features/welcome/components/WelcomeHook.vue',
    '../src/features/welcome/components/WelcomeHero.vue',
    '../src/features/welcome/components/WelcomeFlow.vue',
    '../src/features/welcome/components/WelcomeTools.vue',
    '../src/features/welcome/components/WelcomePreview.vue',
    '../src/features/welcome/closing/ParticleFinale.vue',
    '../src/features/welcome/closing/useRevealStage.ts',
    '../src/features/welcome/composables/useBranch.ts',
    '../src/features/welcome/composables/useScrollEngine.ts',
  ]
  for (const f of files) {
    const src = read(f)
    assert.ok(!/\bsticky\b/.test(src), `${f} sticky`)
    assert.ok(!/scrollY|pinnedProgress|passProgress|sectionProgress|addEventListener\('(scroll|wheel)'/.test(src), `${f} scroll`)
    assert.ok(!/h-\[\d{3}vh\]|\d{3}vh/.test(src), `${f} vh height`)
  }
})

test('마무리에는 FITROUTE 입자 글자와 CTA 버튼(BaseButton)이 있고, 첫 화면 CTA 도 BaseButton 이다', () => {
  const closing = read('../src/features/welcome/components/WelcomeClosing.vue')
  assert.match(closing, /<ParticleFinale/)
  const finale = read('../src/features/welcome/closing/ParticleFinale.vue')
  assert.match(finale, /useParticleWord\(canvas, \{ text: 'FITROUTE'/)
  assert.match(finale, /<BaseButton :to="\{ name: 'Signup' \}"/)
  assert.match(finale, /내 경험으로 시작하기/)
  assert.match(finale, /id="start"/)
  const hero = read('../src/features/welcome/components/WelcomeHero.vue')
  assert.match(hero, /<BaseButton/)
  assert.ok(!hero.includes('<RouterLink'))
  const preview = read('../src/features/welcome/components/WelcomePreview.vue')
  assert.match(preview, /<FlowPreview/)
  assert.match(preview, /useRevealStage/)
})

test('입자 분해 글자: 동작 줄이기에서는 dissolve 를 읽지 않고 항상 완성된 글자를 그린다', () => {
  const src = read('../src/features/welcome/composables/useParticleWord.ts')
  assert.match(src, /reduced \? 0 :/)
})

test('첫 장면: 큰 글씨 두 문장과 서비스 한 줄 소개(NCS·생성형 AI)가 있고, 5초 안에 멈추며 동작 줄이기에서는 움직이지 않는다', () => {
  const hook = read('../src/features/welcome/components/WelcomeHook.vue')
  assert.match(hook, /경험을 쌓았는데,<\/span>/)
  assert.match(hook, /방향은 아직인가요\?<\/span>/)
  assert.match(hook, /이제, <em>내 경험<\/em>에서/)
  assert.match(hook, /<em>가능성<\/em>을 발견해보세요\./)
  assert.match(hook, /공공데이터\(NCS\)와 생성형 AI/)
  const starts = [...hook.matchAll(/--in: ([\d.]+)s/g)].map((m) => Number(m[1]))
  assert.ok(starts.length >= 6)
  assert.ok(Math.max(...starts) + 0.9 < 5)
  // 숨김(opacity: 0)과 움직임은 모두 no-preference 안에만 있다
  const style = hook.slice(hook.indexOf('<style'))
  const outside = style.slice(0, style.indexOf('@media (prefers-reduced-motion: no-preference)'))
  assert.ok(!/opacity|animation/.test(outside))
})

test('다음 화면: 핵심 문구·부제(NCS·생성형 AI)·버튼이 한 화면에 있고 "가장 잘 맞는"을 단정하지 않는다', () => {
  const hero = read('../src/features/welcome/components/WelcomeHero.vue')
  // 물음은 첫 장면에서 크게 하므로 여기서 되풀이하지 않는다
  assert.ok(!hero.includes('경험을 쌓았는데'))
  assert.match(hero, /나의 직무 방향이 됩니다/)
  assert.match(hero, /공공데이터\(NCS\)와 생성형 AI/)
  assert.ok(!hero.includes('가장 잘 맞는'))
  assert.ok(!hero.includes('제안합니다'))
  assert.match(hero, /이유와 함께/)
  // 동작 줄이기에서는 진입 모션이 없다
  assert.match(hero, /if \(reduced\) return undefined/)
  const finale = read('../src/features/welcome/closing/ParticleFinale.vue')
  assert.match(finale, /한국산업인력공단 NCS/)
  assert.match(finale, /AI는 설명만 해요/)
})

test('헤더: 시작하기는 BaseButton + 은은한 주기 펄스(동작 줄이기 제외)·호버 확대, 모바일 바탕은 bg-bg/90 + blur 이고 blend 없음', () => {
  const header = read('../src/features/welcome/components/WelcomeHeader.vue')
  assert.match(header, /<BaseButton :to="\{ name: 'Signup' \}" size="sm" class="start-cta">시작하기/)
  assert.match(header, /bg-bg\/90/)
  assert.match(header, /backdrop-blur/)
  assert.ok(!header.includes('mix-blend-difference'))
  assert.match(header, /@media \(prefers-reduced-motion: no-preference\)/)
  assert.match(header, /animation: start-pulse/)
  assert.match(header, /scale\(1\.04\)/)
  assert.ok(!header.includes('subscribeFrame'))
})

test('관찰 경계는 % 가 아니라 높이 기반 px 이고 기준선(0.86)과 같다', () => {
  assert.equal(revealRootMargin(844), '0px 0px -118px 0px')
  assert.equal(revealRootMargin(800), '0px 0px -112px 0px')
  const src = read('../src/features/welcome/closing/useRevealStage.ts')
  assert.ok(!/rootMargin:\s*'[^']*%/.test(src))
  assert.match(src, /addEventListener\('resize'/)
  // 첫 장면·핵심 문구·흐름·도구·마무리가 쓰는 useInView 도 같다. 넓고 낮은 창에서 글자가 영영 안 나타나지 않게 한다
  assert.equal(revealRootMargin(500, 0.7), '0px 0px -150px 0px')
  const inView = read('../src/features/welcome/composables/useInView.ts')
  assert.match(inView, /rootMargin: revealRootMargin\(window\.innerHeight, line\)/)
  assert.match(inView, /addEventListener\('resize'/)
  for (const f of ['components/WelcomeHook', 'components/WelcomeHero', 'closing/ParticleFinale']) {
    assert.ok(!/useInView\([^)]*%/.test(read(`../src/features/welcome/${f}.vue`)), f)
  }
})
