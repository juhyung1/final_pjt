import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { pagerBlock } from '../src/utils/pagerBlocks.ts'

// 쪽은 0 부터. 화면의 1~5 는 0~4 다.
test('1쪽: 1~5 묶음, 이전 없음, 다음은 6쪽', () => {
  assert.deepEqual(pagerBlock(0, 12, 5), { pages: [0, 1, 2, 3, 4], prev: null, next: 5 })
})

test('5쪽(끝 칸)도 같은 묶음 1~5', () => {
  assert.deepEqual(pagerBlock(4, 12, 5), { pages: [0, 1, 2, 3, 4], prev: null, next: 5 })
})

test('6쪽: 6~10 묶음, 이전은 1쪽, 다음은 11쪽', () => {
  assert.deepEqual(pagerBlock(5, 12, 5), { pages: [5, 6, 7, 8, 9], prev: 0, next: 10 })
})

test('마지막 묶음이 덜 차면 남은 쪽만, 다음 없음', () => {
  assert.deepEqual(pagerBlock(11, 12, 5), { pages: [10, 11], prev: 5, next: null })
})

test('마지막 묶음이 꽉 차면 다음 없음', () => {
  assert.deepEqual(pagerBlock(9, 10, 5), { pages: [5, 6, 7, 8, 9], prev: 0, next: null })
})

test('쪽이 5 이하면 한 묶음이라 ‹ › 가 한 쪽씩 옮긴다', () => {
  assert.deepEqual(pagerBlock(0, 3, 5), { pages: [0, 1, 2], prev: null, next: 1 })
  assert.deepEqual(pagerBlock(1, 3, 5), { pages: [0, 1, 2], prev: 0, next: 2 })
  assert.deepEqual(pagerBlock(2, 3, 5), { pages: [0, 1, 2], prev: 1, next: null })
  assert.deepEqual(pagerBlock(0, 5, 5), { pages: [0, 1, 2, 3, 4], prev: null, next: 1 })
})

test('쪽 이동 줄: 한 쪽뿐이면 없고, « » 는 10쪽이 넘을 때만, ‹ › 는 갈 곳이 없을 때 눌리지 않는다', () => {
  const pager = readFileSync(
    new URL('../src/components/common/BasePager.vue', import.meta.url),
    'utf8',
  )
  assert.match(pager, /<nav\s+v-if="totalPages > 1"/)
  assert.match(pager, /EDGE_MIN_PAGES = 10\n/)
  assert.match(pager, /totalPages > EDGE_MIN_PAGES/)
  // v-if 는 줄 전체와 « » 세 곳뿐이다. ‹ › 는 숨기지 않는다.
  assert.deepEqual(pager.match(/v-if="[^"]+"/g), [
    'v-if="totalPages > 1"',
    'v-if="hasEdges"',
    'v-if="hasEdges"',
  ])
  assert.match(pager, /:disabled="prevTarget === null"/)
  assert.match(pager, /:disabled="nextTarget === null"/)
})

test('전체 1쪽, 0쪽', () => {
  assert.deepEqual(pagerBlock(0, 1, 5), { pages: [0], prev: null, next: null })
  assert.deepEqual(pagerBlock(0, 0, 5), { pages: [], prev: null, next: null })
})

test('범위를 벗어난 쪽은 끝으로 맞추고, 이상한 묶음 크기는 1 로 본다', () => {
  assert.deepEqual(pagerBlock(99, 12, 5), { pages: [10, 11], prev: 5, next: null })
  assert.deepEqual(pagerBlock(-3, 12, 5).pages, [0, 1, 2, 3, 4])
  assert.deepEqual(pagerBlock(2, 4, 0), { pages: [2], prev: 1, next: 3 })
})

// 채용 공고(등록 공고, 실시간 공공기관)에서만 켠다. 다른 화면은 옛 동작 그대로여야 한다.
test('blockSize 는 채용 공고 목록 두 곳에서만 켠다', () => {
  const root = new URL('../src/', import.meta.url)
  const users = [
    'components/posting/ApplicationListTab.vue',
    'components/posting/LivePostingPanel.vue',
    'views/admin/AdminPostingView.vue',
    'views/admin/AdminRequirementView.vue',
    'views/admin/AdminUserView.vue',
    'views/community/CommunityActivityView.vue',
    'views/community/CommunityListView.vue',
    'views/job/PostingListView.vue',
    'views/job/ScrapListView.vue',
    'views/record/ExperienceListView.vue',
    'views/record/ExperimentListView.vue',
  ]
  const on = users.filter((f) => /:block-size=/.test(readFileSync(new URL(f, root), 'utf8')))
  assert.deepEqual(on, ['components/posting/LivePostingPanel.vue', 'views/job/PostingListView.vue'])
})
