// 커뮤니티 사이드바 인기글 Top 3·내 활동 (12/21 QA, PR 기록 docs/juhyung1/changes/2026-12-21-커뮤니티-사이드바.md)
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { createMemoryHistory, createRouter } from 'vue-router'
import {
  ACTIVITY_EMPTY,
  ACTIVITY_TYPES,
  DEFAULT_ACTIVITY,
  POPULAR_DAYS,
  activityFromQuery,
} from '../src/features/community/communityActivity.ts'
import { communityRoutes } from '../src/router/communityRoutes.ts'
import { MY_PAGE_MENU, MENUS, isMenuActive, sectionOf } from '../src/components/layout/navMenus.ts'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')

test('인기글은 최근 7일, 내 활동은 네 종류를 서버와 같은 값·순서로 쓴다', () => {
  assert.equal(POPULAR_DAYS, 7)
  assert.deepEqual(
    ACTIVITY_TYPES.map((t) => [t.value, t.label]),
    [
      ['WRITTEN', '내가 쓴 글'],
      ['LIKED', '좋아요한 글'],
      ['COMMENTED', '댓글 단 글'],
      ['SCRAPPED', '스크랩한 글'],
    ],
  )
  for (const t of ACTIVITY_TYPES) assert.ok(ACTIVITY_EMPTY[t.value])
  const service = read(
    '../../backend/src/main/java/com/ssafy/jobslab/domain/community/service/PostService.java',
  )
  assert.match(service, /POPULAR_DAYS = 7/)
  assert.match(service, /List\.of\("WRITTEN", "LIKED", "COMMENTED", "SCRAPPED"\)/)
})

test('주소 쿼리 type 이 모르는 값이면 내가 쓴 글을 보인다', () => {
  assert.equal(activityFromQuery('SCRAPPED'), 'SCRAPPED')
  assert.equal(activityFromQuery('liked'), DEFAULT_ACTIVITY)
  assert.equal(activityFromQuery(''), 'WRITTEN')
})

test('내 활동 화면 경로는 로그인 전용이고 글 상세(숫자 id)와 겹치지 않는다', async () => {
  const stub = { render: () => null }
  const routes = communityRoutes.map((r) => (r.component ? { ...r, component: stub } : r))
  const router = createRouter({ history: createMemoryHistory(), routes })
  await router.push('/community/activity?type=LIKED')
  const route = router.currentRoute.value
  assert.equal(route.name, 'CommunityActivity')
  assert.equal(route.meta.auth, true)
  await router.push('/community/12')
  assert.equal(router.currentRoute.value.name, 'PostDetail')
  // 개인 화면이라 상단 메뉴가 아니라 마이페이지 목록에 있다(12/22)
  const community = MENUS.find((m) => m.to === '/community')
  assert.equal(isMenuActive(community, '/community/activity'), false)
  assert.equal(sectionOf('/community/activity', '/community/activity?type=LIKED'), MY_PAGE_MENU)
})

test('API 는 인기글(공개)·내 활동 수·내 활동 목록 세 주소를 부른다', () => {
  const api = read('../src/api/posts.ts')
  assert.match(api, /http\.get<RawPostItem\[\]>\('\/posts\/popular'\)/)
  assert.match(api, /http\.get<RawActivityCounts>\('\/users\/me\/post-activity'\)/)
  assert.match(api, /'\/users\/me\/posts', \{\s*params: \{ type, page, size \}/)
})

test('사이드바: 인기글은 누구나, 내 활동은 로그인했을 때만 보이고 줄마다 내 활동 화면으로 간다', () => {
  const sidebar = read('../src/features/community/components/CommunitySidebar.vue')
  assert.match(sidebar, /<PopularPostsCard \/>/)
  assert.match(sidebar, /<MyActivityCard v-if="auth\.isLoggedIn" \/>/)
  const popular = read('../src/features/community/components/PopularPostsCard.vue')
  assert.match(popular, /최근 \{\{ POPULAR_DAYS \}\}일 · 좋아요순/)
  assert.match(popular, /최근 \{\{ POPULAR_DAYS \}\}일 동안 좋아요를 받은 글이 없어요\./)
  assert.match(popular, /name: 'PostDetail', params: \{ id: post\.id \}/)
  const mine = read('../src/features/community/components/MyActivityCard.vue')
  assert.match(mine, /name: 'CommunityActivity', query: \{ type: type\.value \}/)
  const list = read('../src/views/community/CommunityListView.vue')
  assert.match(list, /<CommunitySidebar class="lg:w-64 lg:shrink-0" \/>/)
})

test('mock 도 서버와 같은 규칙: 7일 안·좋아요 있는 글만, 내 활동은 로그인 필요·모르는 종류는 400', () => {
  const mock = read('../src/api/mock/posts.js')
  assert.match(mock, /p\.createdAt >= since && likeCount\(p\) > 0/)
  assert.match(mock, /\.slice\(0, 3\)/)
  assert.match(
    mock,
    /url === '\/users\/me\/post-activity' && method === 'get'\) \{\s*if \(!userId\) return needLogin\(\)/,
  )
  assert.match(mock, /'INVALID_ACTIVITY_TYPE'/)
})

test('내 활동 목록이 줄어 지금 쪽이 비면 마지막 쪽으로 옮긴다(빈 안내 대신 남은 글을 보인다)', () => {
  const list = read('../src/features/community/composables/useMyPostList.ts')
  assert.match(
    list,
    /if \(data\.content\.length === 0 && page\.value > 0 && totalElements\.value > 0\) \{\s*router\.replace\(\{ query: \{ \.\.\.route\.query, page: String\(totalPages\.value - 1\) \} \}\)/,
  )
})

test('글 목록 표는 조회와 좋아요를 머리글·칸이 따로 있는 두 열로 둔다(게시판 목록·내 활동 공용)', () => {
  const cols = read('../src/features/community/postListColumns.ts')
  assert.match(cols, /\n {2}view: '/)
  assert.match(cols, /\n {2}like: '/)
  assert.doesNotMatch(cols, /\n {2}stats: /)
  const head = read('../src/features/community/components/PostListHead.vue')
  assert.match(head, /<span :class="POST_COLUMN\.view">조회<\/span>/)
  assert.match(head, /<span :class="POST_COLUMN\.like">좋아요<\/span>/)
  assert.doesNotMatch(head, />조회·좋아요</)
  const item = read('../src/features/community/components/PostListItem.vue')
  assert.match(item, /:class="POST_COLUMN\.view" :aria-label="`조회 \$\{post\.viewCount\}회`"/)
  assert.match(item, /:class="POST_COLUMN\.like" :aria-label="`좋아요 \$\{post\.likeCount\}개`"/)
  assert.doesNotMatch(item, /POST_COLUMN\.stats/)
  // 두 화면이 같은 표를 쓴다
  for (const v of ['CommunityListView', 'CommunityActivityView']) {
    assert.match(read(`../src/views/community/${v}.vue`), /<PostListTable /)
  }
})
