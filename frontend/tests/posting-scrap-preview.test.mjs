import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

// 12/21 QA 9번: 채용 공고 화면에서도 관심 공고 목록이 보이게. 필터 칸 위 "내 관심 공고" 블록(사용자 결정).
// composable 은 http 클라이언트를 끌어와 시험에서 바로 부를 수 없어 글자로 확인한다.
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
const view = read('../src/views/job/PostingListView.vue')
const card = read('../src/features/posting/components/ScrapPreviewCard.vue')
const preview = read('../src/features/posting/composables/useScrapPreview.ts')

test('회원이면 목록 보기 오른쪽 칸에서 필터 카드 위에 내 관심 공고가 온다', () => {
  assert.match(
    view,
    /<div class="flex shrink-0 flex-col gap-4 lg:w-64">\s*<ScrapPreviewCard v-if="auth\.isLoggedIn" \/>\s*<BaseCollapse\s+id="posting-filter"/,
  )
  // 접힌 필터 카드가 남기는 빈 간격을 없애는 규칙은 그대로다
  assert.match(view, /:class="cn\(!showFilters && 'max-lg:-mb-6'\)"/)
})

test('최근 저장한 5개와 전체 수를 회원일 때만 불러온다', () => {
  assert.match(preview, /export const SCRAP_PREVIEW_COUNT = 5/)
  assert.match(preview, /items\.value = page\.content\.slice\(0, SCRAP_PREVIEW_COUNT\)/)
  assert.match(preview, /total\.value = page\.totalElements/)
  assert.match(preview, /if \(!auth\.isLoggedIn\) \{\s*items\.value = \[\]/)
  assert.match(preview, /watch\(\(\) => auth\.isLoggedIn, load, \{ immediate: true \}\)/)
})

test('블록은 전체 보기 링크를 두고, 항목을 누르면 원래 공고 상세로 간다', () => {
  assert.match(card, /:to="\{ name: 'ScrapList' \}"[\s\S]*?전체 보기 →/)
  // 12/22: 관심 공고에 실시간 공공기관 공고도 섞여 갈 곳이 종류마다 다르다(savedPosting.ts 시험이 두 주소를 확인한다).
  assert.match(card, /:to="savedPostingRoute\(item\)"/)
  assert.match(card, /<DeadlineBadge :end-date="item\.expiresAt" :expired="item\.expired" \/>/)
})

test('좁은 화면에서는 머리 줄만 두고 목록은 lg 부터 보인다', () => {
  assert.match(card, /<div class="max-lg:hidden">\s*<BaseSkeletonList/)
  assert.match(card, /<BaseTextButton @click="load">다시 시도<\/BaseTextButton>/)
})
