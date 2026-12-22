// 12/22 사용자 요청: 커뮤니티 게시글 목록을 최신순·조회수순·좋아요순·스크랩순으로 본다(기본 최신순).
// 서버 순서는 백엔드 PostEngagementApiTest 가 확인한다. 여기서는 순수 함수(정렬 옵션·mock 순서)를 직접 부르고,
// http 를 끌어오는 composable·화면·mock 요청 처리는 글자로 확인한다.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { POST_SORTS as MOCK_SORTS, byPinThenSort } from '../src/api/mock/postOrder.js'
import {
  DEFAULT_POST_SORT,
  POST_SORTS,
  isPostSort,
  postSortQuery,
  toPostSort,
} from '../src/features/community/postSort.ts'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

test('정렬은 최신순·조회수순·좋아요순·스크랩순 네 개이고 mock 이 받는 값과 같다', () => {
  assert.deepEqual(
    POST_SORTS.map((s) => [s.value, s.label]),
    [
      ['latest', '최신순'],
      ['views', '조회수순'],
      ['likes', '좋아요순'],
      ['scraps', '스크랩순'],
    ],
  )
  assert.deepEqual(
    MOCK_SORTS,
    POST_SORTS.map((s) => s.value),
  )
  assert.equal(DEFAULT_POST_SORT, 'latest')
})

test('주소의 sort 가 없거나 모르는 값이면 최신순이고, 최신순은 주소에 적지 않는다', () => {
  for (const value of ['', 'popular', 'VIEWS']) assert.equal(toPostSort(value), 'latest')
  for (const { value } of POST_SORTS) {
    assert.equal(isPostSort(value), true)
    assert.equal(toPostSort(value), value)
  }
  assert.equal(postSortQuery('latest'), '')
  assert.equal(postSortQuery('likes'), 'likes')
})

const post = (id, createdAt, extra = {}) => ({ id, createdAt, ...extra })
const order = (rows, sort) => [...rows].sort(byPinThenSort(sort)).map((p) => p.id)

test('mock 은 고른 기준 내림차순으로 늘어놓는다', () => {
  const rows = [
    post(1, '2026-12-01T00:00:00', { viewCount: 30, likes: [1] }),
    post(2, '2026-12-02T00:00:00', { viewCount: 10, likes: [1, 2, 3], scraps: [1] }),
    post(3, '2026-12-03T00:00:00', { viewCount: 20, scraps: [1, 2, 3] }),
    post(4, '2026-12-04T00:00:00', { likes: [1, 2], scraps: [1, 2] }),
  ]
  assert.deepEqual(order(rows, 'latest'), [4, 3, 2, 1])
  assert.deepEqual(order(rows, 'views'), [1, 3, 2, 4])
  assert.deepEqual(order(rows, 'likes'), [2, 4, 1, 3])
  assert.deepEqual(order(rows, 'scraps'), [3, 4, 2, 1])
})

test('mock 은 기준이 같으면 최신순, 시각도 같으면 id 큰 글이 먼저다', () => {
  const rows = [
    post(1, '2026-12-02T00:00:00'),
    post(2, '2026-12-01T00:00:00'),
    post(3, '2026-12-03T00:00:00'),
    post(4, '2026-12-03T00:00:00'),
  ]
  for (const sort of MOCK_SORTS) assert.deepEqual(order(rows, sort), [4, 3, 1, 2])
})

test('mock 의 고정 글은 어떤 정렬이든 맨 위이고, 나중에 고정한 글이 더 위다', () => {
  const many = { viewCount: 99, likes: [1, 2, 3], scraps: [1, 2, 3] }
  const rows = [
    post(1, '2026-12-05T00:00:00', many),
    post(2, '2026-12-01T00:00:00', { ...many, pinnedAt: '2026-12-10T00:00:00' }),
    post(3, '2026-12-02T00:00:00', { pinnedAt: '2026-12-11T00:00:00' }),
  ]
  for (const sort of MOCK_SORTS) assert.deepEqual(order(rows, sort), [3, 2, 1])
})

test('mock 은 모르는 sort 를 400 INVALID_SORT 로 거절하고 빈 값은 최신순이다', () => {
  const mock = read('src/api/mock/posts.js')
  assert.match(mock, /const sort = params\.sort \|\| 'latest'/)
  assert.match(mock, /!POST_SORTS\.includes\(sort\)\)\s*return error\(400, 'INVALID_SORT'/)
  assert.match(mock, /\.sort\(byPinThenSort\(sort\)\)/)
})

test('목록 상태: 정렬은 주소 쿼리에 두고 바뀌면 첫 쪽부터 다시 부른다', () => {
  const list = read('src/features/community/composables/usePostList.ts')
  assert.match(list, /const sort = computed\(\(\) => toPostSort\(one\(route\.query\.sort\)\)\)/)
  // setQuery 는 page 를 넘기지 않으면 지운다(첫 쪽). 게시판·직무·검색어는 route.query 를 이어받아 그대로다.
  assert.match(list, /setQuery\(\{ sort: postSortQuery\(value\) \}\)/)
  assert.match(list, /sort: sort\.value === DEFAULT_POST_SORT \? undefined : sort\.value,/)
  assert.match(list, /JSON\.stringify\(\[filters\.value, sort\.value, page\.value\]\)/)
  // 정렬은 조건이 아니다
  assert.match(
    list,
    /const hasFilter = computed\(\(\) => Boolean\(filters\.value\.jobRoleId \|\| filters\.value\.keyword\)\)/,
  )
})

test('화면: 글이 있을 때만 정렬 줄을 보이고, "조건 지우기"·"전체 해제"는 정렬을 지우지 않는다', () => {
  const view = read('src/views/community/CommunityListView.vue')
  assert.match(
    view,
    /<PostSortBar\s+v-if="items\.length > 0"\s+:sort="list\.sort\.value"\s+@sort="list\.selectSort"/,
  )
  assert.match(
    view,
    /const clearApplied = \(\) => list\.setQuery\(\{ jobRoleId: '', keyword: '' \}\)/,
  )
  assert.match(view, /v-if="list\.hasFilter\.value" variant="secondary" @click="clearApplied"/)
  assert.match(view, /items\.value\.map\(\(post\) => post\.id\)\.join\(','\)/)
  const bar = read('src/features/community/components/PostSortBar.vue')
  assert.match(bar, /<BaseToggleGroup\s+label="정렬"\s+size="sm"\s+:options="POST_SORTS"/)
})
