import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { MENUS, isChildActive, isMenuActive } from '../src/components/layout/navMenus.ts'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')

// 12/21 상단바 개편(사용자 결정)으로 직무 비교는 상단 메뉴에서 직무 분석의 세부 메뉴로 옮겼다.
// 그 전 QA 결정(직무 비교 메뉴 → /jobs, /jobs 에서는 직무 비교만 강조)은 대체됐다. 비교는 여전히 직무를 고르는 목록(/jobs)으로 보낸다.
// 12/23 사용자 피드백: 직무 목록과 직무 비교가 같은 화면이라 직무 목록 메뉴를 없애고 직무 비교 하나로 합쳤다.
test('직무 비교는 직무 분석의 세부 메뉴이고 직무를 고르는 /jobs 로 간다(파라미터 없는 /jobs/compare 는 빈 상태)', () => {
  assert.equal(
    MENUS.find((x) => x.label === '직무 비교'),
    undefined,
  )
  const analysis = MENUS.find((x) => x.label === '직무 분석')
  const compare = analysis.children.find((c) => c.title === '직무 비교')
  assert.equal(compare.to, '/jobs')
  assert.equal(compare.activePath, '/jobs/compare')
})

test('직무 비교·비교 결과·직무 상세·격차 화면은 모두 직무 분석이 강조된다', () => {
  for (const path of [
    '/jobs',
    '/jobs/',
    '/jobs/compare',
    '/jobs/3',
    '/jobs/3/gap',
    '/analysis',
    '/cards',
  ]) {
    const active = MENUS.filter((m) => isMenuActive(m, path)).map((m) => m.label)
    assert.deepEqual(active, ['직무 분석'], path)
  }
})

test('직무 목록 메뉴는 없고, 직무 고르기 화면은 예전 주소로 들어와도 직무 비교가 강조된다', () => {
  const titles = MENUS.flatMap((m) => m.children).map((c) => c.title)
  assert.ok(!titles.includes('직무 목록'))
  const analysis = MENUS.find((x) => x.label === '직무 분석')
  assert.deepEqual(
    analysis.children.map((c) => c.title),
    ['내 직무 분석', '직무 비교', '직무 희망 카드', '공유 관리'],
  )
  const activeOn = (url) =>
    analysis.children.filter((c) => isChildActive(c, url.split('?')[0], url)).map((c) => c.title)
  for (const url of [
    '/jobs',
    '/jobs/',
    '/jobs?keyword=API',
    '/jobs?mode=compare',
    '/jobs/?mode=compare',
    '/jobs?mode=compare&keyword=API',
    '/jobs/compare',
    '/jobs/compare?a=1&b=2',
  ]) {
    assert.deepEqual(activeOn(url), ['직무 비교'], url)
  }
  assert.deepEqual(activeOn('/jobs/3'), [])
})

test('체크아웃 문항 이름은 몰입도·다시 하고 싶은 정도이고 양 끝의 뜻을 적는다', () => {
  const src = read('../src/features/experience/components/ExperienceCheckinFields.vue')
  assert.match(src, /label="몰입도"/)
  assert.match(src, /label="다시 하고 싶은 정도"/)
  assert.doesNotMatch(src, /얼마나 몰입했나요|또 하고 싶은가요/)
  assert.match(src, /hint="1 다시 하고 싶지 않다 ~ 5 꼭 다시 하고 싶다"/)
  assert.match(src, /hint="1 전혀 몰입하지 못했다 ~ 5 매우 몰입했다"/)
  // 작성 화면과 모달이 같은 칸을 쓴다
  for (const name of ['CheckinModal', 'ExperienceCheckoutSection']) {
    assert.match(
      read(`../src/features/experience/components/${name}.vue`),
      /<ExperienceCheckinFields/,
    )
  }
})

test('4분면 가로축 눈금은 0·50·100 세 개다', () => {
  const src = read('../src/components/analysis/QuadrantChart.vue')
  assert.match(src, /X_TICKS = \[0, 50, 100\]/)
  assert.match(src, /v-for="tick in X_TICKS"/)
})

test('직무 분석 머리글에는 다시 분석 버튼 하나만 있다(12/22)', () => {
  const src = read('../src/components/analysis/AnalysisHeader.vue')
  assert.equal((src.match(/<BaseButton/g) ?? []).length, 1)
  assert.doesNotMatch(src, /size="sm"/)
})

test('데스크톱 메뉴는 1100px부터 보이고 그 아래는 햄버거다', () => {
  const header = read('../src/components/layout/AppHeader.vue')
  const mobile = read('../src/components/layout/AppMobileMenu.vue')
  assert.doesNotMatch(header, /\blg:|max-lg:|\bxl:|max-xl:/)
  assert.match(header, /hidden flex-1 justify-center (self-stretch )?min-\[1100px\]:flex/)
  assert.match(header, /min-\[1100px\]:hidden/)
  assert.match(header, /max-\[1099px\]:hidden/)
  assert.match(mobile, /min-\[1100px\]:hidden/)
  assert.doesNotMatch(mobile, /\blg:hidden|\bxl:hidden/)
})

test('상단바 계정은 첫 글자 원만 두고, 전체 닉네임은 메뉴 머리말과 버튼 이름에 남긴다', () => {
  const menu = read('../src/components/layout/AppAccountMenu.vue')
  assert.match(menu, /<AccountInitial :name="auth\.user\?\.nickname" \/>/)
  assert.match(menu, /:label="`내 계정 메뉴, \$\{auth\.user\?\.nickname/)
  assert.match(menu, /#header>[\s\S]*truncate[^"]*">\{\{\s*auth\.user\?\.nickname/)
})

// 12/23 사용자 결정: 다크 모드에서도 배경·박스는 지금 색 그대로. only 가 빠지면 크롬 계열 자동 다크 모드가 다시 색을 뒤집는다.
test('브라우저 자동 다크 모드가 색을 뒤집지 않게 밝은 색으로 고정한다(로딩 화면 포함)', () => {
  assert.match(read('../src/styles/base.css'), /html \{[^}]*color-scheme: only light;/)
  assert.match(read('../index.html'), /<meta name="color-scheme" content="only light">/)
})
