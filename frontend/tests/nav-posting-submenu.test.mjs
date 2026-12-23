import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  ADMIN_MENU,
  MY_PAGE_MENU,
  SETTINGS_MENU,
  boardTitleOf,
  sectionOf,
  COMMUNITY_CHILDREN,
  MENUS,
  POSTING_CHILDREN,
  isChildActive,
  isMenuActive,
} from '../src/components/layout/navMenus.ts'

// 12/21 QA 7번: 상단바에서 관심 공고로 가는 길이 없었다. 채용 공고에 하위 메뉴(공고 검색·관심 공고·내 일정)를 둔다.
// 같은 날 상단바 개편(사용자 결정): "누르면 펼침" 대신 메뉴 줄에 올리면 모든 메뉴의 세부 메뉴가 한 패널에 펼쳐지고, 상단 메뉴를 누르면 이동한다.
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')

test('채용 공고 하위 메뉴는 공고 검색·실시간 공고·관심 공고·자소서·지원 관리 순서다', () => {
  const posting = MENUS.find((m) => m.label === '채용 공고')
  assert.equal(posting.children, POSTING_CHILDREN)
  assert.deepEqual(
    posting.children.map((c) => [c.title, c.to]),
    [
      ['등록 공고', '/postings'],
      ['실시간 공고', '/postings?tab=live'],
      ['관심 공고', '/scraps'],
      ['자소서', '/cover-letters'],
      ['지원 관리', '/schedules'],
    ],
  )
})

test('홈 메뉴는 없고(로고가 홈) 모든 메뉴에 세부 메뉴가 있다', () => {
  assert.deepEqual(
    MENUS.map((m) => m.label),
    ['경험 기록', '직무 분석', '실험실', '채용 공고', '커뮤니티'],
  )
  for (const menu of [...MENUS, ADMIN_MENU]) assert.ok(menu.children?.length, menu.label)
  // 상단 메뉴를 누르면 가는 곳(to)은 세부 메뉴 첫 항목과 같은 화면이다(커뮤니티는 게시판 기본값 화면)
  for (const menu of MENUS.filter((m) => m.label !== '커뮤니티'))
    assert.equal(menu.to, menu.children[0].to, menu.label)
})

test('실험실 세부 메뉴는 내 실험·실험 제안·챌린지다', () => {
  const lab = MENUS.find((m) => m.label === '실험실')
  assert.deepEqual(
    lab.children.map((c) => c.title),
    ['내 실험', '실험 제안', '챌린지'],
  )
})

test('데스크톱 메뉴 칸은 같은 폭 열이고 세부 항목은 자기 칸 너비에 글자를 가운데 둔다', () => {
  const nav = read('../src/components/layout/AppNav.vue')
  assert.match(nav, /auto-cols-fr grid-flow-col/)
  assert.match(nav, /absolute inset-x-0 top-full/)
  assert.equal(nav.match(/items-center justify-center rounded-md/g)?.length, 2)
})

test('커뮤니티 세부 메뉴는 게시판 네 개이고, 같은 게시판이면 강조된다', () => {
  assert.deepEqual(
    COMMUNITY_CHILDREN.map((c) => c.title),
    ['실험 후기', '멘토 Q&A', '자유 게시판', '팀 모집'],
  )
  const free = COMMUNITY_CHILDREN.find((c) => c.title === '자유 게시판')
  assert.equal(isChildActive(free, '/community', '/community?board=FREE'), true)
  assert.equal(isChildActive(free, '/community', '/community?board=REVIEW'), false)
  // 직무·검색어·쪽 번호가 붙어도 같은 게시판이다
  const filtered = '/community?jobRoleId=3&board=FREE&keyword=a%26b&page=2#list'
  assert.equal(isChildActive(free, '/community', filtered), true)
  // board 가 없거나 모르는 값이면 기본 게시판(실험 후기) 하나만 강조된다
  for (const url of ['/community', '/community/', '/community?page=2', '/community?board=NOPE']) {
    const on = COMMUNITY_CHILDREN.filter((c) => isChildActive(c, url.split('?')[0], url))
    assert.deepEqual(
      on.map((c) => c.title),
      ['실험 후기'],
      url,
    )
  }
  // 글 상세는 게시판 목록이 아니다
  assert.equal(isChildActive(COMMUNITY_CHILDREN[0], '/community/3', '/community/3'), false)
  const list = MENUS[0].children[0]
  assert.equal(isChildActive(list, '/experiences/new', '/experiences/new'), false)
})

test('하위 메뉴의 어느 화면에 있어도 채용 공고만 현재 위치로 강조된다', () => {
  const posting = MENUS.find((m) => m.label === '채용 공고')
  for (const path of ['/postings', '/postings/3', '/scraps', '/schedules', '/scraps/']) {
    assert.equal(isMenuActive(posting, path), true, path)
    const others = MENUS.filter((m) => m !== posting && isMenuActive(m, path)).map((m) => m.label)
    assert.deepEqual(others, [], path)
  }
})

test('데스크톱 메뉴는 올리거나 초점이 오면 세부 메뉴 패널을 펼치고, 상단 메뉴는 이동 링크다', () => {
  const nav = read('../src/components/layout/AppNav.vue')
  assert.match(nav, /@mouseenter="expand"/)
  assert.match(nav, /@mouseleave="collapseSoon"/)
  assert.match(nav, /@focusin="expand"/)
  assert.match(nav, /<RouterLink\s+:to="menu\.to"/)
  assert.match(nav, /v-for="child in menu\.children"/)
  assert.match(nav, /watch\(\(\) => route\.fullPath, collapse\)/)
})

test('드롭다운은 펼침 여부를 트리거에 넘기고, 지금 화면의 항목을 표시한다', () => {
  const dropdown = read('../src/components/layout/AppDropdown.vue')
  assert.match(dropdown, /<slot :open="open" \/>/)
  assert.match(dropdown, /exact-active-class="bg-primary-50 hover:bg-primary-50"/)
})

test('모바일 전체 메뉴는 채용 공고 이름 아래에 하위 항목을 들여 쓰고, 누르면 메뉴를 닫는다', () => {
  const mobile = read('../src/components/layout/AppMobileMenu.vue')
  assert.match(mobile, /<template v-if="menu\.children">/)
  assert.match(mobile, /<li v-for="child in menu\.children" :key="child\.title">/)
  assert.match(
    mobile,
    /:to="child\.to"[\s\S]*?@click="onMove\(child\.to, \$event\)"[\s\S]*?\{\{ child\.title \}\}/,
  )
})

test('펼침 아이콘(chevron-down)이 아이콘 표에 있다', () => {
  const icons = read('../src/utils/icons.ts')
  assert.match(icons, /\| 'chevron-down'/)
  assert.match(icons, /'chevron-down': \{\s*size: 16,/)
})

test('줄 길이가 비슷하다: 세부 메뉴는 메뉴마다 3~5개다', () => {
  for (const menu of MENUS) {
    assert.ok(menu.children.length >= 3 && menu.children.length <= 5, menu.label)
  }
})

test('세부 메뉴의 주소를 열면 그 항목 하나만 켜지고, 상단 메뉴도 하나만 켜진다', () => {
  for (const menu of [...MENUS, ADMIN_MENU, MY_PAGE_MENU, SETTINGS_MENU])
    for (const child of menu.children) {
      const path = child.to.split('?')[0]
      assert.equal(sectionOf(path, child.to), menu, child.to)
      const on = menu.children.filter((c) => isChildActive(c, path, child.to))
      assert.deepEqual(
        on.map((c) => c.title),
        [child.title],
        child.to,
      )
      if (MENUS.includes(menu))
        assert.deepEqual(
          MENUS.filter((m) => isMenuActive(m, path)).map((m) => m.label),
          [menu.label],
          child.to,
        )
    }
})

test('상세·회고 같은 안쪽 화면에는 사이드바가 없고, 직무 비교 결과에는 있다', () => {
  for (const path of [
    '/',
    '/postings/3',
    '/postings/live/3',
    '/experiments/1/retro',
    '/community/3',
    '/jobs/1',
    '/users/1',
  ])
    assert.equal(sectionOf(path, path), null, path)
  assert.equal(sectionOf('/jobs/compare', '/jobs/compare?ids=1,2').label, '직무 분석')
})

test('내 팀은 커뮤니티 메뉴의 팀 모집 바로 아래에 있고 마이페이지에는 없다', () => {
  const community = MENUS.find((m) => m.label === '커뮤니티')
  assert.deepEqual(
    community.children.slice(-2).map((c) => c.title),
    ['팀 모집', '내 팀'],
  )
  assert.equal(
    MY_PAGE_MENU.children.some((c) => c.to === '/team'),
    false,
  )
  assert.equal(boardTitleOf('/team'), '실험 후기') // 내 팀은 게시판이 아니다
})

test('커뮤니티 활동·GitHub 연결은 상단 메뉴가 아니라 마이페이지에 있다', () => {
  for (const path of ['/community/activity', '/github']) {
    assert.equal(sectionOf(path, path), MY_PAGE_MENU, path)
    assert.equal(
      MENUS.some((m) => isMenuActive(m, path)),
      false,
      path,
    )
  }
})

test('게시판 제목은 메뉴 이름과 같다', () => {
  assert.equal(boardTitleOf('/community?board=FREE&page=2'), '자유 게시판')
  assert.equal(boardTitleOf('/community'), '실험 후기')
})
