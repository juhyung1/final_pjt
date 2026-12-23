import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8')

test('메뉴 제목 높이는 AppLayout 한 곳에서 정하고 사이드바 제목과 본문 여백이 같이 쓴다', () => {
  const layout = read('components/layout/AppLayout.vue')
  assert.match(layout, /min-\[1100px\]:\[--sidebar-title-height:--spacing\(\d+\)\]/)
  assert.match(layout, /pt-\[calc\(var\(--sidebar-title-height\)\+--spacing\(3\)\)\] print:pt-0/)
  assert.match(layout, /section &&\s*!isMyPage &&/)
  const sidebar = read('components/layout/SectionSidebar.vue')
  assert.match(sidebar, /h-\(--sidebar-title-height\) border-b border-ink/)
})

test('글 한 줄은 조회 · 좋아요 · 댓글 · 스크랩 순서이고 게시판 칩은 섞인 목록에서만 보인다', () => {
  const item = read('features/community/components/PostListItem.vue')
  const at = ['조회 ${', '좋아요 ${', '댓글 ${', "'bookmark-fill' : 'bookmark'"].map((mark) =>
    item.lastIndexOf(mark),
  )
  assert.ok(at.every((index) => index > 0))
  assert.deepEqual(
    at,
    [...at].sort((a, b) => a - b),
  )
  // 고정 핀은 칩 자리(맨 왼쪽)에 있고 제목보다 앞이다
  assert.ok(item.indexOf('title="고정"') < item.indexOf('<BaseChip v-if="board"'))
  assert.match(read('views/community/CommunityActivityView.vue'), /<PostListTable[^>]*show-board/)
  assert.doesNotMatch(read('views/community/CommunityListView.vue'), /show-board/)
})

test('회원이 AI 를 시작하는 화면에는 남은 횟수가 있다', () => {
  const files = [
    'features/assistant/components/AssistantPanel.vue',
    'components/analysis/BriefingCard.vue',
    'components/experiment/RetroCoaching.vue',
    'components/experiment/RetroForm.vue',
    'components/posting/CoverWriteSide.vue',
    'features/experience/components/CompetencyTagEditor.vue',
    'components/experiment/ProposalRequestBar.vue',
  ]
  for (const file of files) assert.match(read(file), /<AiQuotaNotice\b/, file)
})

test('현재 비밀번호는 칸을 벗어날 때 확인하고 제출 단추로 옮길 때는 확인하지 않는다', () => {
  const card = read('features/account/components/PasswordChangeCard.vue')
  assert.match(card, /@blur="onCurrentBlur"/)
  const flow = read('features/account/composables/usePasswordChange.ts')
  assert.match(flow, /type === 'submit'/)
  assert.match(
    read('api/passwords.ts'),
    /'\/users\/me\/password\/check'[\s\S]*skipErrorToast: true/,
  )
})
