import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

test('스크롤바 자리를 늘 비워 둔다(html scrollbar-gutter: stable)', () => {
  assert.match(read('src/styles/base.css'), /html\s*\{\s*scrollbar-gutter: stable;/)
})

test('스크롤 유도 표시는 앱 레이아웃에 한 번만 붙고 동작 줄이기에서는 튀지 않는다', () => {
  const layout = read('src/components/layout/AppLayout.vue')
  assert.equal((layout.match(/<AppScrollHint/g) ?? []).length, 1)
  assert.ok(layout.indexOf('<AppScrollHint') > layout.indexOf('<AppFooter />'))
  const hint = read('src/components/layout/AppScrollHint.vue')
  assert.match(hint, /motion-safe:animate-scroll-hint/)
  assert.match(hint, /scrollBy\(\{ top: window\.innerHeight/)
})

test('AI 추출·저장·삭제가 끝나 목록을 다시 읽을 때는 로딩 표시로 목록을 바꾸지 않는다', () => {
  const src = read('src/features/admin/composables/useAdminPostings.ts')
  assert.match(src, /async function load\(keepList = false\)/)
  assert.match(src, /if \(!keepList\) loading\.value = true/)
  assert.match(src, /status === 'failed'\) load\(true\)/)
  // 버튼 클릭 이벤트가 keepList 로 새어 들어가지 않는다
  assert.match(read('src/views/admin/AdminPostingView.vue'), /@click="\(\) => p\.load\(\)"/)
})

test('첫 화면: 본문은 .container 로 좌우 여백을 맞추고 로고를 누르면 첫 화면을 다시 만든다', () => {
  const view = read('src/views/landing/WelcomeView.vue')
  // 화면 끝까지 바탕을 까는 구간(기능 탭·실린더·마무리)은 안쪽에서, 나머지는 감싸는 .container 로 맞춘다
  assert.match(view, /<div :key="introKey" class="container /)
  for (const file of ['WelcomeChapters', 'WelcomeCylinder']) {
    assert.match(read(`src/features/welcome/components/${file}.vue`), /class="\s*container[ "]/)
  }
  assert.match(read('src/features/welcome/closing/ParticleFinale.vue'), /<div class="container">/)
  assert.match(view, /<WelcomeHeader @logo="restartIntro" \/>/)
  assert.match(view, /introKey\.value \+= 1/)
  assert.match(view, /await smoothScrollTo\(0, LOGO_MAX_SECONDS\)/)
  assert.match(view, /const LOGO_MAX_SECONDS = 1\.8\n/)
  assert.match(
    read('src/features/welcome/components/WelcomeHeader.vue'),
    /@click\.prevent="emit\('logo'\)"/,
  )
})

test('공고 상세: 오른쪽 사이드는 화면에 고정돼 안에서 스크롤하고(막대는 숨김) 넓은 화면에서 좌우 여백을 늘린다', () => {
  const src = read('src/views/job/PostingDetailView.vue')
  assert.match(src, /lg:sticky [^']*lg:overflow-y-auto lg:scrollbar-hidden/)
  assert.match(src, /xl:px-8 2xl:px-16/)
})

test('커뮤니티 좋아요·스크랩: 누르기 전은 빈 아이콘, 누른 뒤는 색을 칠한 아이콘', () => {
  const src = read('src/features/community/components/PostEngagementButton.vue')
  assert.match(src, /on: 'heart-fill',\s+off: 'heart'/)
  assert.match(src, /on: 'bookmark-fill',\s+off: 'bookmark'/)
  assert.match(src, /pressed && KINDS\[kind\]\.icon/)
  const icons = read('src/utils/icons.ts')
  for (const name of ['bookmark:', "'bookmark-fill'", 'heart:', "'heart-fill'"]) assert.ok(icons.includes(name))
})

test('자소서: 문항마다 삭제 버튼이 있고 window.confirm 대신 화면 안 확인창을 쓴다', () => {
  const view = read('src/components/posting/CoverQuestionTabs.vue')
  assert.match(view, /<BaseCloseButton/)
  assert.match(view, /<BaseConfirm/)
  const work = read('src/features/posting/composables/useCoverQuestions.ts')
  const remove = work.slice(work.indexOf('function removeQuestion'))
  assert.match(remove, /splice\(index, 1\)/)
  assert.doesNotMatch(remove, /window\.confirm/)
})

test('자소서: 지금 보는 문항만 검사해 요청하고 안내에는 그 문항 번호를 쓴다', () => {
  const work = read('src/features/posting/composables/useCoverWorkspace.ts')
  assert.match(work, /questions\.value\.slice\(index, index \+ 1\)/)
  assert.match(work, /replace\(\/\^1번 문항\/, `\$\{index \+ 1\}번 문항`\)/)
})

test('자소서: 연 공고를 기억해 지원 공고 칸에 남기고 칩은 칸 밖으로 넘치지 않는다', () => {
  assert.match(read('src/components/posting/CoverPostingBar.vue'), /useRecentCoverPostings/)
  assert.match(read('src/components/common/BaseChip.vue'), /max-w-full[\s\S]*min-w-0 truncate/)
})

test('경험 공백: 공고에서 왔으면 공고로 돌아가는 링크를 보여 준다', () => {
  assert.match(
    read('src/components/posting/PostingMatchCard.vue'),
    /fromPosting: String\(posting\.id\)/,
  )
  const view = read('src/views/job/JobGapView.vue')
  assert.match(view, /route\.query\.fromPosting/)
  assert.match(view, /공고로 돌아가기/)
})

test('팀 안내 문구를 자연스럽게 고쳤다', () => {
  const src = read('src/components/team/TeamSharedItem.vue')
  assert.match(src, /내가 공유한 기록이에요\. 팀원이 피드백을 남기면,/)
  assert.match(src, /에서 채택할 수 있어요\./)
  assert.doesNotMatch(src, /내 작업이에요\./)
})

test('4분면: 칸마다 이름·옅은 색이 있고 추천 직무를 크게 강조한다', () => {
  const src = read('src/components/analysis/QuadrantChart.vue')
  for (const name of ['잘하고 좋아함', '해 보고 싶음', '해 봤지만 글쎄', '아직 탐색 전'])
    assert.ok(read('src/api/analyses.ts').includes(name))
  assert.match(src, /QUADRANT_NAMES\[cell\.key\]/)
  assert.match(src, /topRoleId\(scores\)/)
  assert.match(src, /ring-primary-600/)
  assert.match(src, /truncate/)
})

test('분석 화면: 새 기록이 있으면 다시 분석하기 안내가 뜬다', () => {
  const src = read('src/components/analysis/AnalysisStatusNotices.vue')
  assert.match(src, /새 기록이 있어요/)
  assert.match(src, />다시 분석하기</)
})

test('칩: 동작(× 버튼)이 든 칩은 슬롯을 감싸지 않아 버튼이 글자 옆에 남고 누르는 영역이 잘리지 않는다', () => {
  const chip = read('src/components/common/BaseChip.vue')
  assert.match(chip, /v-if="actions"[^>]*><slot \/><\/span>/)
  const applied = read('src/components/common/BaseAppliedFilters.vue')
  assert.match(applied, /<BaseChip[^>]*\bactions\b/)
  assert.match(applied, /<span class="min-w-0 truncate">\{\{ chip\.text \}\}<\/span>/)
})

test('자소서: 공고·알림 작업이 바뀌면 열려 있던 문항 삭제 확인을 닫는다', () => {
  const view = read('src/views/job/CoverLetterView.vue')
  // 삭제 확인을 가진 문항 줄을 새로 그려 닫는다
  assert.match(view, /<CoverQuestionTabs :key="`\$\{postingId\}-\$\{aiJobId\}`"/)
})
