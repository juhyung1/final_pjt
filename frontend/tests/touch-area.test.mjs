import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

// 모바일에서 누르는 영역을 44px(min-h-11)로 넓힌 공통 컴포넌트. 실제 크기는 브라우저에서 재고, 여기서는 클래스가 빠지는 것만 막는다.
const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8')

test('체크박스와 선택 칩은 모바일에서 높이 44px 이상이다', () => {
  for (const name of ['BaseCheckbox', 'BaseChipSelect', 'BaseOptionGroup'])
    assert.match(read(`components/common/${name}.vue`), /max-md:min-h-11/, name)
})

test('적용한 조건의 × 는 20px 칸 둘레로 12px 씩 넓혀 44px 로 눌린다', () => {
  const source = read('components/common/BaseAppliedFilters.vue')
  assert.match(source, /size-5/)
  assert.match(source, /before:-inset-3/)
})

test('팀에서 나가면 화면 안 문구가 아니라 토스트로 알린다', () => {
  assert.match(
    read('features/team/composables/useTeamPage.ts'),
    /showToast\(\{ \.\.\.TEAM_LEFT_TOAST/,
  )
  assert.doesNotMatch(read('views/team/TeamView.vue'), /leftNotice/)
})
