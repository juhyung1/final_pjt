import assert from 'node:assert/strict'
import test from 'node:test'
import {
  availableSteps,
  clampIndex,
  computeTooltipPosition,
  decideAutoStart,
  nextPresentIndex,
  hasSeenTour,
  markTourSeen,
  shouldAutoShow,
  shouldOpenNow,
  stepLabel,
  tooltipWidth,
  tourStorageKey,
} from '../src/features/tour/tourLogic.ts'
import { PAGE_TOURS, stepsForPage } from '../src/features/tour/tourSteps.ts'

const memory = () => {
  const m = new Map()
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), m }
}

test('저장 키는 버전과 화면 이름을 담는다', () => {
  assert.equal(tourStorageKey('Home'), 'fitroute:tour:v1:Home')
})

test('처음엔 안 본 것으로, 표시하면 본 것으로 읽힌다(화면마다 따로)', () => {
  const s = memory()
  assert.equal(hasSeenTour(s, 'Analysis'), false)
  markTourSeen(s, 'Analysis')
  assert.equal(hasSeenTour(s, 'Analysis'), true)
  assert.equal(hasSeenTour(s, 'Home'), false)
})

test('저장소가 없거나 예외를 던져도 터지지 않는다', () => {
  assert.equal(hasSeenTour(null, 'Home'), false)
  assert.doesNotThrow(() => markTourSeen(null, 'Home'))
  const broken = {
    getItem() { throw new Error('denied') },
    setItem() { throw new Error('denied') },
  }
  assert.equal(hasSeenTour(broken, 'Home'), false)
  assert.doesNotThrow(() => markTourSeen(broken, 'Home'))
})

test('자동 표시는 처음 방문이고 보여 줄 단계가 있을 때만', () => {
  assert.equal(shouldAutoShow(false, 2), true)
  assert.equal(shouldAutoShow(true, 2), false)
  assert.equal(shouldAutoShow(false, 0), false)
})

test('화면에 없는 요소의 단계는 건너뛴다', () => {
  const steps = [{ selector: '#a' }, { selector: '#b' }, { selector: '#c' }]
  const got = availableSteps(steps, (sel) => sel !== '#b')
  assert.deepEqual(got.map((x) => x.selector), ['#a', '#c'])
  assert.deepEqual(availableSteps(steps, () => false), [])
})

test('단계 번호는 범위 안에 머물고 "n / 전체"로 표시된다', () => {
  assert.equal(clampIndex(-1, 3), 0)
  assert.equal(clampIndex(9, 3), 2)
  assert.equal(clampIndex(1, 0), 0)
  assert.equal(stepLabel(0, 4), '1 / 4')
  assert.equal(stepLabel(3, 4), '4 / 4')
})

test('말풍선은 기본 아래, 아래가 모자라면 위로 뒤집힌다', () => {
  const vp = { width: 390, height: 800 }
  const tip = { width: 320, height: 160 }
  const a = computeTooltipPosition({ top: 100, left: 20, width: 100, height: 40 }, tip, vp)
  assert.equal(a.placement, 'bottom')
  assert.equal(a.top, 152)
  const b = computeTooltipPosition({ top: 700, left: 20, width: 100, height: 40 }, tip, vp)
  assert.equal(b.placement, 'top')
  assert.equal(b.top, 700 - 12 - 160)
})

test('가로는 화면 안(여백 8px)에 머문다: 390px 폭', () => {
  const vp = { width: 390, height: 800 }
  const tip = { width: 320, height: 120 }
  const left = computeTooltipPosition({ top: 100, left: 0, width: 30, height: 30 }, tip, vp)
  assert.equal(left.left, 8)
  const right = computeTooltipPosition({ top: 100, left: 360, width: 30, height: 30 }, tip, vp)
  assert.equal(right.left, 390 - 320 - 8)
})

test('위아래 모두 모자라면 화면 안으로 눌러 넣는다', () => {
  const vp = { width: 390, height: 300 }
  const tip = { width: 320, height: 200 }
  const p = computeTooltipPosition({ top: 20, left: 20, width: 340, height: 260 }, tip, vp)
  assert.ok(p.top >= 8 && p.top + 200 <= 300 - 8)
})

test('말풍선 폭은 좁은 화면에서 양옆 여백을 뺀다', () => {
  assert.equal(tooltipWidth(390), 320)
  assert.equal(tooltipWidth(320), 304)
})

test('안내 데이터: 홈 3~6단계, 다른 화면 2~4단계, 커뮤니티 없음', () => {
  assert.ok(PAGE_TOURS.Home.length >= 3 && PAGE_TOURS.Home.length <= 6)
  for (const [key, steps] of Object.entries(PAGE_TOURS)) {
    if (key !== 'Home') assert.ok(steps.length >= 2 && steps.length <= 4, key)
    for (const s of steps) assert.match(s.selector, /^\[data-tour="[\w-]+"\]$/)
  }
  assert.deepEqual(stepsForPage('CommunityList'), [])
  assert.deepEqual(stepsForPage(null), [])
  assert.ok(!Object.keys(PAGE_TOURS).some((k) => /^(Community|Post(Detail|Form|Edit|New))/.test(k)))
})

test('늦게 생기는 요소가 있으면 모두 준비될 때까지 기다리고, 마지막 시도에서는 있는 것만으로 연다', () => {
  assert.equal(shouldOpenNow(false, 1, 3, false), false)
  assert.equal(shouldOpenNow(false, 3, 3, false), true)
  assert.equal(shouldOpenNow(false, 1, 3, true), true)
  assert.equal(shouldOpenNow(false, 0, 3, true), false)
  assert.equal(shouldOpenNow(true, 3, 3, true), false)
})

const st = (n) => ({ selector: `[data-tour="${n}"]`, title: n, body: n })

test('둘러보는 도중 사라진 요소는 건너뛴다(다음/이전), 갈 곳이 없으면 -1', () => {
  const steps = [st('a'), st('b'), st('c')]
  const exists = (sel) => sel !== '[data-tour="b"]'
  assert.equal(nextPresentIndex(steps, 0, 1, exists), 2)
  assert.equal(nextPresentIndex(steps, 2, -1, exists), 0)
  assert.equal(nextPresentIndex(steps, 2, 1, exists), -1)
  assert.equal(nextPresentIndex(steps, 0, -1, exists), -1)
  assert.equal(nextPresentIndex(steps, 0, 1, () => false), -1)
})

test('자동 시작 판단: 이미 열려 있으면 멈추고, 모달이 열려 있으면 횟수 없이 기다린다', () => {
  const base = { seen: false, tourActive: false, modalOpen: false, availableCount: 2, totalCount: 2, tries: 0, maxTries: 10 }
  assert.equal(decideAutoStart(base), 'open')
  assert.equal(decideAutoStart({ ...base, tourActive: true }), 'stop')
  assert.equal(decideAutoStart({ ...base, seen: true }), 'stop')
  assert.equal(decideAutoStart({ ...base, totalCount: 0 }), 'stop')
  assert.equal(decideAutoStart({ ...base, modalOpen: true, tries: 10 }), 'wait')
  assert.equal(decideAutoStart({ ...base, availableCount: 1 }), 'wait')
  assert.equal(decideAutoStart({ ...base, availableCount: 1, tries: 10 }), 'open')
  assert.equal(decideAutoStart({ ...base, availableCount: 0, tries: 10 }), 'stop')
})

test('12/21 결정: 온보딩 안내는 홈 화면에만 있다', () => {
  assert.deepEqual(Object.keys(PAGE_TOURS), ['Home'])
  assert.deepEqual(stepsForPage('ExperienceList'), [])
})
