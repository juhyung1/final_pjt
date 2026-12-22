import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  cylinderRadius,
  dragTurns,
  facing,
  nearestTurn,
  nextTurn,
  prevTurn,
  wrapIndex,
} from '../src/features/welcome/utils/cylinder.ts'
import { nextStop } from '../src/utils/scrollHint.ts'
import { easeInOut, scrollSeconds } from '../src/features/welcome/utils/scroll.ts'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')

test('실린더: 카드가 많을수록 반지름이 커지고 겹치지 않는다', () => {
  assert.ok(cylinderRadius(300, 9) > cylinderRadius(300, 6))
  const r = cylinderRadius(300, 9, 36)
  const chord = 2 * r * Math.tan(Math.PI / 9)
  assert.ok(chord >= 300 + 36 - 1)
})

test('실린더: 정면 카드는 1, 뒤 카드는 0 에 가깝고, 화면에는 앞의 5장만 남는다', () => {
  assert.ok(Math.abs(facing(0, 0, 8) - 1) < 1e-9)
  assert.ok(Math.abs(facing(0, 4, 8)) < 1e-9)
  const front = Array.from({ length: 9 }, (_, i) => facing(0, i, 9)).filter((f) => f > 0.5)
  assert.equal(front.length, 5)
})

test('카드 번호: 넘긴 칸 수를 0~n-1 로 접는다(뒤로 넘겨도)', () => {
  assert.equal(wrapIndex(0, 9), 0)
  assert.equal(wrapIndex(9, 9), 0)
  assert.equal(wrapIndex(-1, 9), 8)
  assert.equal(wrapIndex(-10, 9), 8)
})

test('옆 카드·Home·End: 가까운 방향으로 돌고 먼 길로 되감지 않는다', () => {
  assert.equal(nearestTurn(0, 2, 9), 2)
  assert.equal(nearestTurn(0, 8, 9), -1)
  assert.equal(nearestTurn(8, 0, 9), 9)
  for (let turn = -20; turn <= 20; turn += 1) {
    for (let i = 0; i < 9; i += 1) {
      const next = nearestTurn(turn, i, 9)
      assert.equal(wrapIndex(next, 9), i)
      assert.ok(Math.abs(next - turn) <= 4)
    }
  }
})

test('끌기: 앞면이 포인터와 같은 거리만큼 움직이고 왼쪽으로 끌면 다음 카드 쪽이다', () => {
  // 원통 둘레만큼 끌면 한 바퀴(9칸)
  assert.ok(Math.abs(dragTurns(-2 * Math.PI * 460, 460, 9) - 9) < 1e-9)
  assert.ok(dragTurns(-100, 460, 9) > 0)
  assert.equal(dragTurns(100, 460, 9), -dragTurns(-100, 460, 9))
})

test('흐르던 중간에 넘겨도 카드가 정면에 맞춰 선다', () => {
  assert.equal(nextTurn(2.3), 3)
  assert.equal(prevTurn(2.3), 2)
  assert.equal(nextTurn(2), 3)
  assert.equal(prevTurn(2), 1)
  assert.equal(nearestTurn(2.3, 8, 9), -1)
})

test('실린더: 끌거나 흐르는 동안에는 회전도 밝기도 전환 없이 바로 따라간다', () => {
  const src = read('../src/features/welcome/components/WelcomeCylinder.vue')
  assert.match(src, /'motion-safe:transition-transform motion-safe:duration-500': !isMoving/)
  assert.match(
    src,
    /'motion-safe:transition-\[opacity,filter\] motion-safe:duration-500': !isMoving/,
  )
})

test('자리 옮기기 스크롤: 한 화면에 1초 넘게 걸리고, 멀수록 길지만 2.4초를 넘지 않는다', () => {
  assert.ok(scrollSeconds(800, 800) >= 1)
  assert.ok(scrollSeconds(-1600, 800) > scrollSeconds(800, 800))
  assert.equal(scrollSeconds(80000, 800), 2.4)
  // 로고로 첫 화면에 돌아갈 때는 상한이 1.8초다. 가까우면 그대로다.
  assert.equal(scrollSeconds(80000, 800, 1.8), 1.8)
  assert.equal(scrollSeconds(800, 800, 1.8), scrollSeconds(800, 800))
  assert.equal(easeInOut(0), 0)
  assert.ok(Math.abs(easeInOut(0.5) - 0.5) < 1e-9)
  assert.equal(easeInOut(2), 1)
})

test('자리 옮기기 스크롤: 사용자가 스크롤하면 멈추고, 동작 줄이기에서는 바로 옮긴다', () => {
  const src = read('../src/features/welcome/composables/smoothScroll.ts')
  for (const name of ['wheel', 'touchstart', 'pointerdown', 'keydown']) {
    assert.ok(src.includes(`'${name}'`), name)
  }
  assert.match(src, /if \(prefersReducedMotion\(\)/)
})

test('입자 글자: 캔버스 전체에서 모여들고, 네모난 경계가 보이지 않게 위쪽을 서서히 투명하게 한다', () => {
  const finale = read('../src/features/welcome/closing/ParticleFinale.vue')
  assert.match(finale, /pointer-events-none absolute inset-x-0 bottom-0/)
  assert.match(finale, /mask-image:linear-gradient\(transparent/)
  // 글자를 키울 때는 점 크기가 아니라 개수를 늘린다
  const word = read('../src/features/welcome/composables/useParticleWord.ts')
  assert.match(word, /const DOT_PER_GAP = 1\.9 \/ 4/)
  assert.match(word, /isNarrow \? 4200 : 18000/)
})

test('랜딩 새로고침·뒤로 가기: 저장된 위치로 건너뛰지 않고 맨 위에서 스크롤해 내려간다', () => {
  const src = read('../src/router/scrollBehavior.ts')
  assert.match(src, /to\.meta\.layout === 'landing'\) return glideToSaved\(/)
  const glide = src.slice(
    src.indexOf('async function glideToSaved'),
    src.indexOf('function headerOffset'),
  )
  assert.ok(glide.indexOf('top: 0') < glide.indexOf('smoothScrollTo(top)'))
  // 그 사이 사용자가 먼저 스크롤했으면 그대로 둔다
  assert.match(glide, /if \(window\.scrollY > 0\) return false/)
})

test('스크롤 화살표: 아직 도착하지 않은 첫 구간을 가리키고, 마지막 구간에 닿으면 사라진다', () => {
  assert.equal(nextStop([800, 1600, 2400], 800), 0)
  assert.equal(nextStop([0, 800, 1600], 800), 1)
  assert.equal(nextStop([-1600, -800, 0], 800), -1)
  const view = read('../src/views/landing/WelcomeView.vue')
  assert.match(view, /const STOPS = \['flow', [^\n]+'tools', 'start'\]/)
  assert.match(view, /:stops="STOPS"/)
  assert.match(view, /@go="scrollToElement"/)
})

test('마지막 버튼은 쉬지 않고 깜빡이고, 동작 줄이기에서는 멈춰 있다', () => {
  const src = read('../src/features/welcome/closing/ParticleFinale.vue')
  assert.match(src, /size="lg" class="finale-cta"/)
  assert.match(
    src,
    /no-preference\) \{\s*\.welcome-root \.finale-cta \{\s*animation: finale-blink 1\.4s ease-in-out infinite/,
  )
})
