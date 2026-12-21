import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { MENUS, POSTING_CHILDREN, isMenuActive } from '../src/components/layout/navMenus.ts'

// 12/21 QA 7번: 상단바에서 관심 공고로 가는 길이 없었다. 채용 공고를 누르면 하위 메뉴(공고 검색·관심 공고·내 일정)가 펼쳐진다.
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')

test('채용 공고 하위 메뉴는 공고 검색·관심 공고·내 일정 순서다', () => {
  const posting = MENUS.find((m) => m.label === '채용 공고')
  assert.equal(posting.children, POSTING_CHILDREN)
  assert.deepEqual(
    posting.children.map((c) => [c.title, c.to]),
    [
      ['공고 검색', '/postings'],
      ['관심 공고', '/scraps'],
      ['내 일정', '/schedules'],
    ],
  )
  // 하위 메뉴는 채용 공고 하나뿐이다(커뮤니티 등은 바로 가는 링크)
  assert.deepEqual(
    MENUS.filter((m) => m.children).map((m) => m.label),
    ['채용 공고'],
  )
})

test('하위 메뉴의 어느 화면에 있어도 채용 공고만 현재 위치로 강조된다', () => {
  const posting = MENUS.find((m) => m.label === '채용 공고')
  for (const path of ['/postings', '/postings/3', '/scraps', '/schedules', '/scraps/']) {
    assert.equal(isMenuActive(posting, path), true, path)
    const others = MENUS.filter((m) => m !== posting && isMenuActive(m, path)).map((m) => m.label)
    assert.deepEqual(others, [], path)
  }
})

test('데스크톱 메뉴는 하위 메뉴가 있으면 AppDropdown 으로 펼치고, 없으면 링크다', () => {
  const nav = read('../src/components/layout/AppNav.vue')
  assert.match(nav, /<AppDropdown\s+v-if="menu\.children"\s+:items="menu\.children"/)
  assert.match(nav, /<BaseIcon\s+name="chevron-down"/)
  assert.match(nav, /open && 'rotate-180'/)
  assert.match(nav, /<RouterLink\s+v-else\s+:to="menu\.to"/)
})

test('드롭다운은 펼침 여부를 트리거에 넘기고, 지금 화면의 항목을 표시한다', () => {
  const dropdown = read('../src/components/layout/AppDropdown.vue')
  assert.match(dropdown, /<slot :open="open" \/>/)
  assert.match(dropdown, /exact-active-class="bg-primary-50 hover:bg-primary-50"/)
})

test('모바일 전체 메뉴는 채용 공고 이름 아래에 하위 항목을 들여 쓰고, 누르면 메뉴를 닫는다', () => {
  const mobile = read('../src/components/layout/AppMobileMenu.vue')
  assert.match(mobile, /<template v-if="menu\.children">/)
  assert.match(mobile, /<li v-for="child in menu\.children" :key="child\.to">/)
  assert.match(mobile, /:to="child\.to"[\s\S]*?@click="\$emit\('close'\)"[\s\S]*?\{\{ child\.title \}\}/)
})

test('펼침 아이콘(chevron-down)이 아이콘 표에 있다', () => {
  const icons = read('../src/utils/icons.ts')
  assert.match(icons, /\| 'chevron-down'/)
  assert.match(icons, /'chevron-down': \{\s*size: 16,/)
})
