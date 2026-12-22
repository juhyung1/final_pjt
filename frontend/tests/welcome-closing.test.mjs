import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'
import {
  FINALE_DELAY,
  FINALE_TIME,
  finaleDissolve,
  rangeProgress,
} from '../src/features/welcome/closing/progress.ts'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
const steps = (n) => Array.from({ length: n + 1 }, (_, i) => i / n)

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
  // 음수 시작 구간: p=0 에서 이미 1 이다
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
const COMPONENTS = '../src/features/welcome/components'
const HOOK = '../src/features/welcome/closing/HookLines.vue'

test('페이지 순서: 후크 → 선언문 → 7단계 챕터 → 실린더 → FITROUTE 마무리', () => {
  const src = read(VIEW)
  const order = [
    '<HookLines />',
    '<WelcomeManifesto />',
    '<WelcomeChapters />',
    '<WelcomeCylinder />',
    '<WelcomeClosing />',
  ]
  const idx = order.map((s) => src.indexOf(s))
  idx.forEach((i) => assert.ok(i > 0))
  for (let i = 1; i < idx.length; i += 1) assert.ok(idx[i] > idx[i - 1])
  assert.ok(!/WelcomeHero|WelcomeFlow|WelcomeTools|WelcomePreview/.test(src))
  // 휠 가로채기(부드러운 스크롤)는 쓰지 않고, 고정 헤더 높이만큼 위를 비운다
  assert.ok(!src.includes('enableSmoothScroll'))
  assert.match(src, /pt-16 md:pt-20/)
  // 로고: 맨 위로 바로 옮기고 첫 구간을 다시 만든다
  assert.match(src, /<WelcomeHeader @logo="restartIntro" \/>/)
  assert.match(src, /<div :key="introKey"/)
})

test('예시 화면 3장과 그 시작 버튼은 없고, 가입은 헤더와 마무리에서 할 수 있다', () => {
  for (const gone of [
    'components/WelcomePreview.vue',
    'closing/FlowPreview.vue',
    'closing/useRevealStage.ts',
  ]) {
    assert.ok(!existsSync(new URL(`../src/features/welcome/${gone}`, import.meta.url)), gone)
  }
  assert.ok(!read(HOOK).includes('내 경험으로 시작하기'))
  for (const file of [
    `${COMPONENTS}/WelcomeHeader.vue`,
    '../src/features/welcome/closing/ParticleFinale.vue',
  ]) {
    assert.match(read(file), /<BaseButton :to="\{ name: 'Signup' \}"/)
  }
})

test('스크롤 고정·스크롤 진행도로 그리는 구간이 없다', () => {
  const files = [
    'components/WelcomeManifesto.vue',
    'components/WelcomeChapters.vue',
    'components/ChapterPanel.vue',
    'components/WelcomeCylinder.vue',
    'composables/useCylinder.ts',
    'composables/useScrollEngine.ts',
  ]
  for (const f of files) {
    const src = read(`../src/features/welcome/${f}`)
    assert.ok(!/\bsticky\b/.test(src), `${f} sticky`)
    assert.ok(
      !/scrollY|pinnedProgress|passProgress|clipPath|addEventListener\('(scroll|wheel)'|@wheel/.test(
        src,
      ),
      `${f} scroll`,
    )
    assert.ok(!/h-\[\d{3}vh\]|\$\{[^}]*\* 100\}vh/.test(src), `${f} vh height`)
  }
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
  // 하단은 다른 화면과 같은 공통 푸터를 쓴다
  assert.ok(!finale.includes('<footer'))
  assert.match(read('../src/views/landing/WelcomeView.vue'), /<\/main>\s*<AppFooter \/>/)
  assert.ok(!finale.includes('첫 경험 하나만 적어 보세요'))
})

test('입자 분해 글자: 동작 줄이기에서는 dissolve 를 읽지 않고 항상 완성된 글자를 그린다', () => {
  const src = read('../src/features/welcome/composables/useParticleWord.ts')
  assert.match(src, /reduced \? 0 :/)
})

test('후크: 스크롤에 기대지 않고 한 화면 안에서 두 막이 겹쳐 시간으로 재생된다', () => {
  const hook = read(HOOK)
  assert.ok(
    !/useRevealStage|IntersectionObserver|data-reveal|subscribeFrame|scrollY|\bsticky\b/.test(hook),
  )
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

test('첫 화면: 질문(h1) → 제안 문장 → 보조 문구가 있다', () => {
  const hook = read(HOOK)
  assert.match(
    hook,
    /<h1[^>]*>\s*<span class="hook-line"><span[^>]*>경험을 쌓았는데,<\/span><\/span>/,
  )
  assert.match(hook, /방향은 아직인가요\?/)
  assert.match(hook, />내 경험<\/em>에서/)
  assert.match(hook, />가능성<\/em>을 발견해보세요\./)
  assert.match(hook, /작은 경험을 기록하고,/)
  assert.match(hook, /나에게 맞는 직무의 단서를 찾아보세요\./)
  // QA 12-12: 첫 화면에서 공공데이터와 생성형 AI를 말한다
  assert.match(hook, /공공데이터\(NCS\)와 생성형 AI/)
})

test('선언문: 검은 문장은 고정이고 강조색 단어만 보이는 동안 굴러가며 바뀐다', () => {
  const src = read(`${COMPONENTS}/WelcomeManifesto.vue`)
  assert.match(src, /WORDS = \['경험', '기록', '실험', '분석'\]/)
  assert.match(src, /useInView\(content, '0px', \{ threshold: 0\.35, once: false \}\)/)
  assert.match(src, /if \(visible && !isStill\) timer = window\.setInterval\(roll, ROLL_MS\)/)
  assert.match(src, /onBeforeUnmount\(\(\) => window\.clearInterval\(timer\)\)/)
  // 바뀌는 단어는 화면 읽기에서 숨기고, 동작 줄이기와 같은 고정 단어를 준다
  assert.match(src, /<span class="sr-only">\{\{ WORDS\[0\] \}\}<\/span>/)
  assert.match(src, /class="roll-mask text-\[var\(--w-accent\)\]" aria-hidden="true"/)
  assert.match(src, /v-if="isStill"/)
  for (const line of ['추천이 아니라,', '으로 고릅니다.', '달라진 판단을 눈으로 확인합니다.']) {
    assert.ok(src.includes(line))
  }
})

test('챕터: 화면 높이 이상의 보통 구간이고 홀짝 바탕이 다르며, 목업은 보일 때만 재생한다', () => {
  const chapters = read(`${COMPONENTS}/WelcomeChapters.vue`)
  assert.match(chapters, /v-for="\(chapter, i\) in CHAPTERS"/)
  assert.match(chapters, /:even="i % 2 === 1"/)
  const panel = read(`${COMPONENTS}/ChapterPanel.vue`)
  assert.match(panel, /min-h-\[100svh\]/)
  assert.match(panel, /even \? 'bg-primary-50' : 'bg-surface'/)
  assert.match(panel, /useInView\(mock, '0px', \{ threshold: 0\.5, once: false \}\)/)
  assert.match(panel, /:active="isPlaying"/)
  // 목업(7칸)이 글(5칸)보다 넓다
  assert.match(panel, /md:col-span-5/)
  assert.match(panel, /md:col-span-7/)
})

test('실린더: 한 화면이고 천천히 흐르다가 끌기·옆 카드·방향키로 넘기며 뒤쪽 카드는 숨긴다', () => {
  const src = read(`${COMPONENTS}/WelcomeCylinder.vue`)
  assert.match(src, /min-h-\[100svh\]/)
  assert.match(src, /touch-pan-y/)
  assert.match(src, /@click="onCardClick\(i\)"/)
  assert.match(src, /tabindex="0"/)
  assert.match(src, /aria-live="polite"/)
  assert.match(src, /:aria-hidden="faces\[i\]! > 0\.5 \? undefined : true"/)
  // 돌아가는 동작은 동작 줄이기에서 없다
  assert.match(src, /motion-safe:transition-transform/)
  const logic = read('../src/features/welcome/composables/useCylinder.ts')
  for (const key of ['ArrowRight', 'ArrowLeft', 'Home', 'End']) assert.ok(logic.includes(key))
  assert.match(logic, /if \(!hasDragged\) moveTo\(/)
  // 마우스를 올리거나 키보드 초점이 있거나 끄는 동안, 그리고 동작 줄이기에서는 저절로 흐르지 않는다
  assert.match(logic, /isHovered\.value \|\| isFocused\.value \|\| pointerId !== null/)
  assert.match(logic, /if \(prefersReducedMotion\(\)\) return/)
})

test('동작 줄이기: 후크는 마지막 장면을, 선언문·챕터는 숨김 없이 바로 보인다', () => {
  const styleParts = (path) => {
    const src = read(path)
    return src.slice(src.indexOf('<style')).split('@media (prefers-reduced-motion: no-preference)')
  }
  const [base, motion] = styleParts(HOOK)
  // 모션 설정 밖: 1막만 숨기고 애니메이션은 없다
  assert.ok(!base.includes('animation'))
  assert.match(base, /\.hook-out \.hook-line > span,\s*\.hook-out \.hook-note\s*\{\s*opacity: 0;/)
  assert.match(motion, /animation:/)
  // 숨기는 모양은 모션을 허용할 때만 있다
  for (const file of ['WelcomeManifesto', 'ChapterPanel']) {
    const [plain, animated] = styleParts(`${COMPONENTS}/${file}.vue`)
    assert.ok(!/opacity|transform/.test(plain), file)
    assert.match(animated, /opacity: 0;/)
  }
  assert.match(
    read('../src/features/welcome/composables/useInView.ts'),
    /prefersReducedMotion\(\) \|\|/,
  )
})

test('헤더: 시작하기는 BaseButton + 은은한 주기 펄스(동작 줄이기 제외)·호버 확대, 모바일 바탕은 bg-bg/90 + blur 이고 blend 없음', () => {
  const header = read('../src/features/welcome/components/WelcomeHeader.vue')
  assert.match(
    header,
    /<BaseButton :to="\{ name: 'Signup' \}" size="sm" class="start-cta">시작하기/,
  )
  assert.match(header, /bg-bg\/90/)
  assert.match(header, /backdrop-blur/)
  assert.ok(!header.includes('mix-blend-difference'))
  assert.match(header, /@media \(prefers-reduced-motion: no-preference\)/)
  assert.match(header, /animation: start-pulse/)
  assert.match(header, /scale\(1\.04\)/)
  assert.ok(!header.includes('subscribeFrame'))
})
