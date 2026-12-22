import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { showInterestRoleHint } from '../src/api/postingListRules.ts'

const src = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')

test('S-19 추천순 안내: 추천순이고 로그인했고 관심 직무가 없을 때만 보인다', () => {
  const base = { sort: 'recommended', isLoggedIn: true, interestRoleIds: [] }
  assert.equal(showInterestRoleHint(base), true)
  assert.equal(showInterestRoleHint({ ...base, interestRoleIds: [1] }), false)
  assert.equal(showInterestRoleHint({ ...base, sort: 'deadline' }), false)
  assert.equal(showInterestRoleHint({ ...base, sort: 'latest' }), false)
  assert.equal(showInterestRoleHint({ ...base, isLoggedIn: false }), false)
})

test('S-19 추천순 안내: 관심 직무를 아직 모르면(불러오는 중·실패) 보이지 않는다', () => {
  assert.equal(
    showInterestRoleHint({ sort: 'recommended', isLoggedIn: true, interestRoleIds: null }),
    false,
  )
})

test('S-19 화면: 안내 문구는 hint 요소 하나이고 마이페이지로 잇는다', () => {
  const view = src('../src/views/job/PostingListView.vue')
  // Figma 이관 뒤: scoped .hint 대신 Tailwind 토큰 클래스, 로직은 useInterestRoleHint 로 옮김.
  assert.match(view, /<p v-if="interestHint"/)
  assert.match(view, /관심 직무를 고르면 그 직무 공고를 먼저 보여 드려요/)
  assert.match(view, /<RouterLink\s+:to="\{ name: 'MyPage', query: \{ tab: 'roles' \} \}"/)
})

// 2026-12-06 팀 결정(유예린): S-10 문구는 master PR #272 를 유지한다.
test('S-10 화면: 마지막 분석 기간 · 새로 분석할 기간 · 적용 안내가 있다', () => {
  const view = src('../src/views/record/AnalysisView.vue')
  const header = src('../src/components/analysis/AnalysisHeader.vue')
  const picker = src('../src/components/analysis/PeriodPicker.vue')
  assert.match(header, /마지막 분석 기간/)
  assert.match(view, /<p class="[^"]*text-text-muted[^"]*">고른 기간은 다시 분석할 때 적용돼요<\/p>/)
  assert.match(picker, /<legend class="sr-only">새로 분석할 기간<\/legend>/)
  assert.doesNotMatch(picker, /<legend[^>]*>분석 기간<\/legend>/)
})

test('기간 선택기: 부모가 기간을 바꾸면(30일 재분석) 선택된 칩도 지금 기간으로 맞춘다', () => {
  const picker = src('../src/components/analysis/PeriodPicker.vue')
  const sync = picker.match(/watch\(model, \(value\) => \{([\s\S]*?)\n\}\)/)
  assert.ok(sync, 'watch(model) 이 있어야 한다')
  assert.match(sync[1], /draft\.value = \{ \.\.\.value \}/)
  assert.match(sync[1], /mode\.value = modeOf\(value\)/)
})
