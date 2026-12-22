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

// ── 구성: 순서와 출처 ──

const VIEW = '../src/views/landing/WelcomeView.vue'

test('페이지 순서: 후크 + 1·2·3 카드 → 선언문 → 7단계 챕터 → 실린더 → FITROUTE 마무리', () => {
  const src = read(VIEW)
  const order = [
    '<HookLines />',
    '<WelcomePreview />',
    '<WelcomeManifesto />',
    '<WelcomeChapters />',
    '<WelcomeCylinder />',
    '<WelcomeClosing />',
  ]
  const idx = order.map((s) => src.indexOf(s))
  idx.forEach((i) => assert.ok(i > 0))
  for (let i = 1; i < idx.length; i += 1) assert.ok(idx[i] > idx[i - 1])
  assert.ok(!/WelcomeHero|WelcomeFlow|WelcomeTools/.test(src))
  // 휠 가로채기(부드러운 스크롤)는 쓰지 않고, 고정 헤더 높이만큼 위를 비운다
  assert.ok(!src.includes('enableSmoothScroll'))
  assert.match(src, /pt-16 md:pt-20/)
  // 로고: 맨 위로 바로 옮기고 첫 구간을 다시 만든다
  assert.match(src, /<WelcomeHeader @logo="restartIntro" \/>/)
  assert.match(src, /<div :key="introKey"/)
})

test('헤더의 구역 이동(flow·tools·start)은 화면에 있는 id 를 가리킨다', () => {
  assert.match(read('../src/features/welcome/components/WelcomeChapters.vue'), /id="flow"/)
  assert.match(read('../src/features/welcome/components/WelcomeCylinder.vue'), /id="tools"/)
  assert.match(read('../src/features/welcome/closing/ParticleFinale.vue'), /id="start"/)
})

test('마무리에는 FITROUTE 입자 글자와 CTA 버튼(BaseButton)이 있고 "시작" 입자 마무리는 없다', () => {
  const closing = read('../src/features/welcome/components/WelcomeClosing.vue')
  assert.match(closing, /<ParticleFinale/)
  const finale = read('../src/features/welcome/closing/ParticleFinale.vue')
  assert.match(finale, /useParticleWord\(canvas, \{ text: 'FITROUTE'/)
  assert.match(finale, /<BaseButton :to="\{ name: 'Signup' \}"/)
  assert.match(finale, /내 경험으로 시작하기/)
  assert.match(finale, /한국산업인력공단 NCS/)
  assert.match(finale, /AI는 설명만 해요/)
  assert.ok(!finale.includes('첫 경험 하나만 적어 보세요'))
})

test('입자 분해 글자: 동작 줄이기에서는 dissolve 를 읽지 않고 항상 완성된 글자를 그린다', () => {
  const src = read('../src/features/welcome/composables/useParticleWord.ts')
  assert.match(src, /reduced \? 0 :/)
})

const HOOK = '../src/features/welcome/closing/HookLines.vue'

test('첫 화면: 질문(h1) → 제안 문장 → 카드 3장 아래 시작 버튼 순서로 문구가 있다', () => {
  const hook = read(HOOK)
  assert.match(hook, /<h1[^>]*>\s*<span class="hook-line"><span[^>]*>경험을 쌓았는데,<\/span><\/span>/)
  assert.match(hook, /방향은 아직인가요\?/)
  assert.match(hook, />내 경험<\/em>에서/)
  assert.match(hook, />가능성<\/em>을 발견해보세요\./)
  assert.match(hook, /작은 경험을 기록하고,/)
  assert.match(hook, /나에게 맞는 직무의 단서를 찾아보세요\./)
  // QA 12-12: 첫 화면에서 공공데이터와 생성형 AI를 말한다
  assert.match(hook, /공공데이터\(NCS\)와 생성형 AI/)
  const preview = read('../src/features/welcome/components/WelcomePreview.vue')
  assert.ok(preview.indexOf('<FlowPreview') < preview.indexOf('내 경험으로 시작하기'))
  assert.match(preview, /<BaseButton :to="\{ name: 'Signup' \}"/)
  assert.match(preview, /useRevealStage/)
})

test('후크: 스크롤에 기대지 않고 한 화면 안에서 두 막이 겹쳐 시간으로 재생된다', () => {
  const hook = read(HOOK)
  assert.ok(!/useRevealStage|IntersectionObserver|data-reveal|subscribeFrame|scrollY|\bsticky\b/.test(hook))
  assert.match(hook, /min-h-\[calc\(100svh-4rem\)\]/)
  assert.equal(hook.match(/col-start-1 row-start-1/g).length, 2)
})

test('후크 시각: 1막이 다 나온 뒤 1초 넘게 머물고, 빠진 다음에 2막이 차례로 나온다', () => {
  const hook = read(HOOK)
  const delays = [...hook.matchAll(/--wc-d: ([\d.]+)s/g)].map((m) => Number(m[1]))
  const out = Number(hook.match(/--wc-out: ([\d.]+)s/)[1])
  const leave = Number(hook.match(/hook-leave ([\d.]+)s/)[1])
  const [q1, q2, note, a1, a2, sub] = delays
  assert.equal(delays.length, 6)
  assert.ok(q1 < q2 && q2 < note)
  assert.ok(out - (note + 0.8) >= 1)
  assert.ok(a1 >= out + leave - 1e-9 && a2 > a1 && sub > a2)
})

test('동작 줄이기: 후크는 마지막 장면을 바로 보이고, 카드·선언문도 숨기지 않는다', () => {
  const hook = read(HOOK)
  const [base, motion] = hook.slice(hook.indexOf('<style')).split('@media (prefers-reduced-motion: no-preference)')
  // 모션 설정 밖: 1막만 숨기고 애니메이션은 없다
  assert.ok(!base.includes('animation'))
  assert.match(base, /\.hook-out \.hook-line > span,\s*\.hook-out \.hook-note\s*\{\s*opacity: 0;/)
  assert.match(motion, /animation:/)
  const css = read('../src/features/welcome/closing/closing.css')
  assert.match(css, /prefers-reduced-motion: reduce\)\s*\{\s*\.wc-fade/)
  const manifesto = read('../src/features/welcome/components/WelcomeManifesto.vue')
  assert.match(manifesto, /if \(prefersReducedMotion\(\)\)/)
})

test('관찰 경계는 % 가 아니라 높이 기반 px 이고 기준선(0.86)과 같다', () => {
  assert.equal(revealRootMargin(844), '0px 0px -118px 0px')
  assert.equal(revealRootMargin(800), '0px 0px -112px 0px')
  const src = read('../src/features/welcome/closing/useRevealStage.ts')
  assert.ok(!/rootMargin:\s*'[^']*%/.test(src))
  assert.match(src, /addEventListener\('resize'/)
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
})
