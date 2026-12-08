import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const src = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
const layout = src('../src/components/layout/AppLayout.vue')
const header = src('../src/components/layout/AppHeader.vue')

test('고정 헤더용 scroll-padding-top 은 헤더 높이(min-h-14 md:min-h-18)와 같은 값이다', () => {
  assert.match(header, /sticky top-0[^"]*\bmin-h-14\b[^"]*\bmd:min-h-18\b/)
  assert.match(layout, /HEADER_SCROLL_PADDING = \['scroll-pt-14', 'md:scroll-pt-18'\]/)
})

test('상단 여백은 헤더를 그리는 화면(landing 이 아닌 화면)에서만, 로그인과 무관하게 켠다', () => {
  assert.match(layout, /const hasHeader = route\.meta\.layout !== 'landing'/)
  assert.match(layout, /classList\.toggle\(name, hasHeader\)/)
  assert.match(layout, /<RouterView v-if="route\.meta\.layout === 'landing'"/)
})

test('하단 탭바 여백은 탭바가 보일 때(로그인, 긴 폼 제외)만 켜고, 사라질 때 두 여백을 모두 정리한다', () => {
  assert.match(layout, /classList\.toggle\(TAB_BAR_SCROLL_PADDING, hasTabBar\.value\)/)
  assert.match(layout, /remove\(\.\.\.HEADER_SCROLL_PADDING, TAB_BAR_SCROLL_PADDING\)/)
})
