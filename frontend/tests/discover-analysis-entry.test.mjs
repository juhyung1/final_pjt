import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  COMPARE_HOW,
  COMPARE_INTRO,
  compareDisabledReason,
} from '../src/features/jobCompare/jobCompareRules.ts'
import { MENUS } from '../src/components/layout/navMenus.ts'

test('비교 버튼이 꺼진 이유: 로그인·두 개 미만은 문구, READY 는 없음', () => {
  assert.equal(compareDisabledReason('LOGIN'), '로그인하면 쓸 수 있어요')
  assert.equal(compareDisabledReason('NEED_MORE'), '직무를 두 개 골라야 켜져요')
  assert.equal(compareDisabledReason('READY'), undefined)
})

test('직무 비교 안내 문구', () => {
  assert.match(COMPARE_INTRO, /두 개/)
  assert.match(COMPARE_HOW, /체크/)
})

test('진행 기록·직무 희망 카드·공유 관리는 분석 머리글이 아니라 메뉴에 있다(12/22)', () => {
  const header = readFileSync('src/components/analysis/AnalysisHeader.vue', 'utf8')
  assert.doesNotMatch(header, /AnalysisProgress|'Shares'|RoleCard/)
  const links = MENUS.flatMap((menu) => menu.children).map((child) => child.to)
  for (const to of ['/analysis/progress', '/cards', '/shares']) assert.ok(links.includes(to), to)
})
