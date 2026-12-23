import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { MENUS } from '../src/components/layout/navMenus.ts'

test('진행 기록·직무 희망 카드·공유 관리는 분석 머리글이 아니라 메뉴에 있다(12/22)', () => {
  const header = readFileSync('src/components/analysis/AnalysisHeader.vue', 'utf8')
  assert.doesNotMatch(header, /AnalysisProgress|'Shares'|RoleCard/)
  const links = MENUS.flatMap((menu) => menu.children).map((child) => child.to)
  for (const to of ['/analysis/progress', '/cards', '/shares']) assert.ok(links.includes(to), to)
})
