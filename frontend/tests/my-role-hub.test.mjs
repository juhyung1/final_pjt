import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { buildHubCards, scoreLine, HUB_CARD_LOCKED_REASON } from '../src/features/myRole/myRoleHub.ts'
import { buildShortcuts } from '../src/features/home/homeShortcuts.ts'

test('카드 4개의 링크 대상이 정해져 있다', () => {
  const cards = buildHubCards(true)
  assert.deepEqual(cards.map((c) => c.to), [
    { name: 'RoleCard' }, { name: 'JobList' }, { name: 'Shares' }, { name: 'AnalysisProgress' },
  ])
  assert.ok(cards.every((c) => c.disabledReason === null))
})

test('분석이 없으면 직무 희망 카드만 이유와 함께 잠긴다', () => {
  const cards = buildHubCards(false)
  assert.equal(cards.find((c) => c.key === 'card').disabledReason, HUB_CARD_LOCKED_REASON)
  assert.equal(cards.filter((c) => c.disabledReason).length, 1)
  assert.match(cards.find((c) => c.key === 'compare').text, /직무 두 개를 골라요/)
})

test('점수 줄은 값이 없으면 미확인', () => {
  assert.equal(scoreLine(72.4, null), '경험 72점 · 하고 싶은 정도 미확인')
})

test('홈 바로가기는 8칸을 지키고 내 직무로 간다', () => {
  const list = buildShortcuts(0)
  assert.equal(list.length, 8)
  assert.deepEqual(list.find((s) => s.title === '내 직무').to, { name: 'MyRoleHub' })
})

test('화면은 빈 상태·오류 재시도를 갖고 메뉴에는 항목이 없다', () => {
  const v = readFileSync(new URL('../src/views/record/MyRoleHubView.vue', import.meta.url), 'utf8')
  assert.match(v, /직무 고르기/)
  assert.match(v, /분석 시작하기/)
  assert.match(v, /다시 시도/)
  assert.doesNotMatch(readFileSync(new URL('../src/components/layout/AppNav.vue', import.meta.url), 'utf8'), /MyRoleHub/)
})
