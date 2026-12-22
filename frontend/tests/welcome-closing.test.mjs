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

test('페이지 순서: 후크 → 기능 탭 → 실린더 → FITROUTE 마무리', () => {
  const src = read(VIEW)
  const order = [
    '<HookLines />',
    '<WelcomeChapters />',
    '<WelcomeCylinder />',
    '<WelcomeClosing />',
  ]
  const idx = order.map((s) => src.indexOf(s))
  idx.forEach((i) => assert.ok(i > 0))
  for (let i = 1; i < idx.length; i += 1) assert.ok(idx[i] > idx[i - 1])
  assert.ok(!/WelcomeHero|WelcomeFlow|WelcomeTools|WelcomePreview|WelcomeManifesto/.test(src))
  // 휠 가로채기(부드러운 스크롤)는 쓰지 않고, 고정 헤더 높이만큼 위를 비운다
  assert.ok(!src.includes('enableSmoothScroll'))
  assert.match(src, /pt-\(--header-height\)/)
  // 로고: 맨 위까지 스크롤해 올라간 뒤 첫 구간을 다시 만든다
  assert.match(src, /if \(await smoothScrollTo\(0, LOGO_MAX_SECONDS\)\) introKey\.value \+= 1/)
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
    'components/WelcomeChapters.vue',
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
  assert.match(finale, /useParticleWord\(canvas, slot, \{ text: 'FITROUTE'/)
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
  assert.match(hook, /min-h-\[calc\(100svh-var\(--header-height\)\)\]/)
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

test('기능 탭: 일곱 기능을 한 화면에서 고르고, 고른 기능의 목업만 보일 때 재생한다', () => {
  const src = read(`${COMPONENTS}/WelcomeChapters.vue`)
  // 큰 모니터에서도 참고한 크기(전체 1200px)로 고정한다
  assert.match(src, /max-w-300 grid-cols-\[580fr_540fr\]/)
  assert.match(src, /v-for="\(chapter, i\) in CHAPTERS"/)
  assert.match(src, /<ChapterMock :kind="CHAPTERS\[current\]!\.key" :active="inView" \/>/)
  for (const role of ['tablist', 'tab', 'tabpanel']) assert.ok(src.includes(`role="${role}"`), role)
  assert.match(src, /:aria-selected="i === current"/)
  assert.match(src, /:tabindex="i === current \? 0 : -1"/)
  for (const key of ['ArrowDown', 'ArrowUp', 'Home', 'End']) assert.ok(src.includes(key), key)
  // 고른 줄의 선이 다 차면 넘어가고, 화면 밖·키보드 초점·동작 줄이기에서는 멈춘다
  assert.match(src, /@animationend="select\(i \+ 1\)"/)
  assert.match(src, /\.tabs:is\(\.is-paused, :has\(:focus-visible\)\) \.tab-line/)
  assert.ok(
    src.indexOf('animation: line-fill') > src.indexOf('prefers-reduced-motion: no-preference'),
  )
})

test('기능 구간(좁은 화면): 세로로 쌓고 화면 가운데에 온 기능만 또렷하게 시연한다', () => {
  assert.match(read(`${COMPONENTS}/WelcomeChapters.vue`), /<ChapterStack v-if="!isWide" \/>/)
  const stack = read(`${COMPONENTS}/ChapterStack.vue`)
  assert.match(stack, /rootMargin: `-\$\{half\}px 0px -\$\{half\}px 0px`/)
  assert.match(stack, /addEventListener\('resize', observe\)/)
  assert.match(stack, /:active="i === current"/)
  assert.match(stack, /'motion-safe:opacity-40': i !== current/)
})

test('랜딩 본문은 로고 안쪽에서 시작해 1200px 에서 멈추고, 큰 글자는 화면이 커져도 고정 크기에서 멈춘다', () => {
  const view = read(VIEW)
  assert.match(view, /\.welcome-root main \.container \{/)
  assert.match(view, /padding-inline: max\(8\.3334vw \+ 2\.5rem, \(100% - 75rem\) \/ 2\);/)
  // 상단바는 공통 .container 를 그대로 쓴다(로고 자리가 로그인·가입 화면과 같다)
  assert.doesNotMatch(view, /\.welcome-root \.container/)
  assert.equal(read(HOOK).match(/clamp\(1\.65rem,7vw,4rem\)/g).length, 2)
  const cylinder = read(`${COMPONENTS}/WelcomeCylinder.vue`)
  assert.match(cylinder, /clamp\(1\.25rem,5\.8vw,3rem\)/)
  for (const src of [view, read(HOOK), cylinder]) assert.ok(!src.includes('--w-u'))
  // 로그인 뒤 상단바(AppHeader)와 같은 높이·로고
  const appHeader = read('../src/components/layout/AppHeader.vue')
  assert.match(appHeader, /min-h-\(--header-height\)/)
  const header = read(`${COMPONENTS}/WelcomeHeader.vue`)
  assert.match(header, /container flex h-\(--header-height\)/)
  for (const src of [appHeader, header])
    assert.match(src, /alt="Fitroute"[^>]*class="[^"]*h-5 w-auto md:h-6"/)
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
  // 올려 두기만 해서는 멈추지 않는다. 누르고 있거나 키보드 초점이 있을 때와 동작 줄이기에서만 흐르지 않는다
  assert.ok(!/pointerenter|isHovered/.test(logic))
  assert.match(logic, /isFocused\.value \|\| pointerId !== null/)
  assert.match(logic, /if \(prefersReducedMotion\(\)\) return/)
})

test('동작 줄이기: 후크는 마지막 장면을 바로 보인다', () => {
  const styleParts = (path) => {
    const src = read(path)
    return src.slice(src.indexOf('<style')).split('@media (prefers-reduced-motion: no-preference)')
  }
  const [base, motion] = styleParts(HOOK)
  // 모션 설정 밖: 1막만 숨기고 애니메이션은 없다
  assert.ok(!base.includes('animation'))
  assert.match(base, /\.hook-out \.hook-line > span,\s*\.hook-out \.hook-note\s*\{\s*opacity: 0;/)
  assert.match(motion, /animation:/)
  assert.match(
    read('../src/features/welcome/composables/useInView.ts'),
    /prefersReducedMotion\(\) \|\|/,
  )
})

test('헤더: 시작하기는 BaseButton + 은은한 주기 펄스(동작 줄이기 제외)·호버 확대, 모바일 바탕은 bg-bg/90 + blur 이고 blend 없음', () => {
  const header = read('../src/features/welcome/components/WelcomeHeader.vue')
  assert.match(header, /<BaseButton :to="\{ name: 'Signup' \}" class="start-cta">시작하기/)
  assert.match(header, /bg-bg\/90/)
  assert.match(header, /backdrop-blur/)
  assert.ok(!header.includes('mix-blend-difference'))
  assert.match(header, /@media \(prefers-reduced-motion: no-preference\)/)
  assert.match(header, /animation: start-pulse/)
  assert.match(header, /scale\(1\.04\)/)
  assert.ok(!header.includes('subscribeFrame'))
})

test('관찰 여백에 % 를 쓰지 않는다. 넓고 낮은 창에서 장면이 영영 시작하지 않는 일을 막는다', () => {
  for (const file of [
    'composables/useInView.ts',
    'composables/useCylinder.ts',
    'closing/ParticleFinale.vue',
    'components/WelcomeChapters.vue',
    'components/ChapterStack.vue',
  ]) {
    const src = read(`../src/features/welcome/${file}`)
    assert.ok(!/rootMargin\s*[:=]\s*['`][^'`\n]*%|useInView\([^)\n]*%/.test(src), file)
  }
})
