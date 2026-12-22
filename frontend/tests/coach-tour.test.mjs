import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { COMMUNITY_CHILDREN, MENUS } from '../src/components/layout/navMenus.ts'
import {
  availableSteps,
  clampIndex,
  computeTooltipPosition,
  decideAutoStart,
  nextPresentIndex,
  hasSeenTour,
  isMenuSelector,
  isOnboardingSeen,
  onboardingCacheKey,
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
    getItem() {
      throw new Error('denied')
    },
    setItem() {
      throw new Error('denied')
    },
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
  assert.deepEqual(
    got.map((x) => x.selector),
    ['#a', '#c'],
  )
  assert.deepEqual(
    availableSteps(steps, () => false),
    [],
  )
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

test('안내 데이터: 홈에만 3~6단계가 있고, 다른 화면에는 안내가 없다', () => {
  assert.ok(PAGE_TOURS.Home.length >= 3 && PAGE_TOURS.Home.length <= 6)
  assert.deepEqual(Object.keys(PAGE_TOURS), ['Home'])
  for (const s of PAGE_TOURS.Home) assert.match(s.selector, /^\[data-tour="[\w-]+"\]$/)
  for (const key of [
    'ExperienceList',
    'Analysis',
    'JobList',
    'PostingList',
    'ScrapList',
    'Schedules',
    'CommunityList',
  ]) {
    assert.deepEqual(stepsForPage(key), [], key)
  }
  assert.deepEqual(stepsForPage(null), [])
})

// 12/22 피드백: 홈 카드 대신 상단 대메뉴를 하나씩 짚는다. 이름·순서는 화면의 메뉴와 같아야 한다.
test('홈 안내는 상단 대메뉴 5개를 화면의 이름·순서 그대로 짚고, 세부 메뉴는 돌지 않는다', () => {
  assert.deepEqual(
    PAGE_TOURS.Home.map((x) => [x.title, x.selector]),
    MENUS.map((m) => [m.label, `[data-tour="menu-${m.to.slice(1)}"]`]),
  )
  assert.equal(PAGE_TOURS.Home.length, 5)
  for (const s of PAGE_TOURS.Home) assert.ok(isMenuSelector(s.selector), s.selector)
  assert.equal(isMenuSelector('[data-tour="gnb-toggle"]'), false)
})

test('안내 설명은 그 메뉴의 화면을 말하고, 커뮤니티는 게시판 이름을 모두 적는다', () => {
  const community = PAGE_TOURS.Home.find((x) => x.title === '커뮤니티')
  for (const board of COMMUNITY_CHILDREN)
    assert.ok(community.body.includes(board.title), board.title)
})

test('상단바와 전체 메뉴 모두 메뉴 이름에 같은 data-tour 를 달고, 둘러보는 동안 전체 메뉴를 펼친다', () => {
  const src = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
  const attr = /:data-tour="`menu-\$\{menu\.to\.slice\(1\)\}`"/g
  assert.equal(src('../src/components/layout/AppNav.vue').match(attr)?.length, 1)
  assert.equal(src('../src/components/layout/AppMobileMenu.vue').match(attr)?.length, 2)
  const header = src('../src/components/layout/AppHeader.vue')
  assert.match(header, /open\.value \|\| tourMenu\.held/)
  assert.match(header, /data-tour="gnb-toggle"/)
  // 대상이 고정 상단바에 있어 문서를 내리지 않는다
  assert.doesNotMatch(src('../src/features/tour/components/CoachTour.vue'), /scrollIntoView/)
})

test('온보딩 본 여부: 기준은 계정이고, 서버가 안 주면 열지 않는다', () => {
  assert.equal(isOnboardingSeen({ serverSeen: false, cachedSeen: false }), false) // 처음 온 회원: 연다
  assert.equal(isOnboardingSeen({ serverSeen: true, cachedSeen: false }), true) // 다른 브라우저에서 이미 봤다
  assert.equal(isOnboardingSeen({ serverSeen: undefined, cachedSeen: false }), true) // 옛 서버: 모름 -> 열지 않는다
  assert.equal(isOnboardingSeen({ serverSeen: false, cachedSeen: true }), true) // 저장이 실패해도 같은 브라우저에서는 다시 안 뜬다
})

test('온보딩 다시 보기(force)는 본 여부와 상관없이 연다', () => {
  assert.equal(isOnboardingSeen({ serverSeen: true, cachedSeen: true, force: true }), false)
  assert.equal(isOnboardingSeen({ serverSeen: undefined, cachedSeen: true, force: true }), false)
})

test('온보딩 캐시 키는 계정마다 다르다', () => {
  assert.notEqual(onboardingCacheKey(1), onboardingCacheKey(2))
  assert.equal(tourStorageKey(onboardingCacheKey(7)), 'fitroute:tour:v1:Home:u7')
  const s = memory()
  markTourSeen(s, onboardingCacheKey(1))
  assert.equal(hasSeenTour(s, onboardingCacheKey(1)), true)
  assert.equal(hasSeenTour(s, onboardingCacheKey(2)), false)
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
  assert.equal(
    nextPresentIndex(steps, 0, 1, () => false),
    -1,
  )
})

test('자동 시작 판단: 이미 열려 있으면 멈추고, 모달이 열려 있으면 횟수 없이 기다린다', () => {
  const base = {
    seen: false,
    tourActive: false,
    modalOpen: false,
    availableCount: 2,
    totalCount: 2,
    tries: 0,
    maxTries: 10,
  }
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
