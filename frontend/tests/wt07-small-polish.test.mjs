import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { MENUS, isMenuActive } from '../src/components/layout/navMenus.ts'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')

test('상단 메뉴의 직무 비교는 직무를 고르는 /jobs 로 간다(파라미터 없는 /jobs/compare 는 빈 상태)', () => {
  const m = MENUS.find((x) => x.label === '직무 비교')
  assert.equal(m.to, '/jobs')
  assert.deepEqual(m.match, ['/jobs/compare'])
  assert.equal(isMenuActive(m, '/jobs'), false)
})

test('직무 비교 화면에서는 직무 비교만 강조되고 직무 분석은 그대로 /jobs 아래에서 강조된다', () => {
  const compare = MENUS.find((x) => x.label === '직무 비교')
  const analysis = MENUS.find((x) => x.label === '직무 분석')
  assert.equal(isMenuActive(compare, '/jobs/compare'), true)
  assert.equal(isMenuActive(analysis, '/jobs/compare'), false)
  assert.equal(isMenuActive(analysis, '/jobs/3'), true)
  assert.equal(isMenuActive(analysis, '/analysis'), true)
  assert.equal(isMenuActive(compare, '/analysis'), false)
})

test('체크인 모달 문항 이름은 몰입도·흥미도다', () => {
  const src = read('../src/features/experience/components/CheckinModal.vue')
  assert.match(src, /\n\s+몰입도\n/)
  assert.match(src, /흥미도 <span/)
  assert.match(src, /label="흥미도 점수"/)
  assert.doesNotMatch(src, /얼마나 몰입했나요|또 하고 싶은가요/)
  assert.match(src, /1 전혀 · 5 매우/)
})

test('4분면 가로축 눈금은 0·50·100 세 개다', () => {
  const src = read('../src/components/analysis/QuadrantChart.vue')
  assert.match(src, /X_TICKS = \[0, 50, 100\]/)
  assert.match(src, /v-for="tick in X_TICKS"/)
})

test('직무 분석 머리글 버튼 네 개는 같은 size 를 쓴다', () => {
  const src = read('../src/components/analysis/AnalysisHeader.vue')
  assert.equal((src.match(/size="md"/g) ?? []).length, 4)
  assert.doesNotMatch(src, /size="sm"/)
})

test('데스크톱 메뉴는 1100px부터 보이고 그 아래는 햄버거다', () => {
  const header = read('../src/components/layout/AppHeader.vue')
  const mobile = read('../src/components/layout/AppMobileMenu.vue')
  assert.doesNotMatch(header, /\blg:|max-lg:|\bxl:|max-xl:/)
  assert.match(header, /hidden flex-1 justify-center min-\[1100px\]:flex/)
  assert.match(header, /min-\[1100px\]:hidden/)
  assert.match(header, /max-\[1099px\]:hidden/)
  assert.match(mobile, /min-\[1100px\]:hidden/)
  assert.doesNotMatch(mobile, /\blg:hidden|\bxl:hidden/)
})

test('상단바 닉네임은 최대 너비와 말줄임으로 가로 넘침을 막는다', () => {
  const menu = read('../src/components/layout/AppAccountMenu.vue')
  assert.match(menu, /max-w-20 truncate[^"]*">\{\{\s*auth\.user\?\.nickname/)
})
