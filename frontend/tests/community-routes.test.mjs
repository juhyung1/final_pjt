import assert from 'node:assert/strict'
import test from 'node:test'
import { createMemoryHistory, createRouter } from 'vue-router'
import { communityRoutes } from '../src/router/communityRoutes.ts'
import {
  COMMUNITY_MATCH,
  MENUS,
  isMenuActive,
  pathMatches,
} from '../src/components/layout/navMenus.ts'

// 화면(.vue)은 노드에서 불러올 수 없어서 빈 컴포넌트로 바꿔 경로 규칙만 확인한다.
const stub = { render: () => null }
// router/index.ts 의 /experiments 경로와 같은 모양 (챌린지 경로와 겹치는지 보려고 먼저 등록한다)
const experimentRoutes = [
  { path: '/experiments/proposals', name: 'ExperimentProposal', component: stub },
  { path: '/experiments', name: 'ExperimentList', component: stub },
  { path: '/experiments/:id', name: 'ExperimentDetail', component: stub },
  { path: '/experiments/:id/retro', name: 'ExperimentRetro', component: stub },
  { path: '/experiments/:id/compare', name: 'ExperimentCompare', component: stub },
]
function makeRouter(experimentsFirst = true) {
  const chRoutes = communityRoutes.map((r) => (r.component ? { ...r, component: stub } : r))
  const routes = experimentsFirst
    ? [...experimentRoutes, ...chRoutes]
    : [...chRoutes, ...experimentRoutes]
  routes.push({ path: '/:pathMatch(.*)*', name: 'NotFound', component: stub })
  return createRouter({ history: createMemoryHistory(), routes })
}
async function go(path, experimentsFirst = true) {
  const router = makeRouter(experimentsFirst)
  await router.push(path)
  return router.currentRoute.value
}

test('챌린지 새 주소: 실험실 아래 목록과 상세', async () => {
  assert.equal((await go('/experiments/challenges')).name, 'ChallengeList')
  const detail = await go('/experiments/challenges/7')
  assert.equal(detail.name, 'ChallengeDetail')
  assert.equal(detail.params.id, '7')
})

test('/experiments/:id 와 겹치지 않는다 (등록 순서와 무관)', async () => {
  for (const first of [true, false]) {
    assert.equal((await go('/experiments/challenges', first)).name, 'ChallengeList')
    assert.equal((await go('/experiments/challenges/7', first)).name, 'ChallengeDetail')
    // 실험 상세·회고·비교는 그대로
    assert.equal((await go('/experiments/5', first)).name, 'ExperimentDetail')
    assert.equal((await go('/experiments/5/retro', first)).name, 'ExperimentRetro')
    assert.equal((await go('/experiments/5/compare', first)).name, 'ExperimentCompare')
    assert.equal((await go('/experiments/proposals', first)).name, 'ExperimentProposal')
    assert.equal((await go('/experiments', first)).name, 'ExperimentList')
  }
})

test('챌린지 옛 주소 4개는 새 주소로 한 번에 보내고 쿼리·해시를 지킨다', async () => {
  for (const base of ['/challenges', '/community/challenges']) {
    const list = await go(`${base}?tab=done#top`)
    assert.equal(list.fullPath, '/experiments/challenges?tab=done#top')
    assert.equal(list.name, 'ChallengeList')
    const detail = await go(`${base}/12?from=card#c`)
    assert.equal(detail.fullPath, '/experiments/challenges/12?from=card#c')
    assert.equal(detail.name, 'ChallengeDetail')
  }
})

test('옛 주소 redirect 는 연쇄 없이 최종 경로로 간다', () => {
  const router = makeRouter()
  for (const old of [
    '/challenges',
    '/challenges/3',
    '/community/challenges',
    '/community/challenges/3',
  ]) {
    const resolved = router.resolve(old)
    assert.equal(resolved.matched.at(-1).redirect !== undefined, true, old)
    const target = resolved.matched.at(-1).redirect(resolved)
    assert.equal(router.resolve(target).name?.toString().startsWith('Challenge'), true, old)
  }
})

test('이름 있는 경로가 새 주소를 만든다 (화면 안 링크가 이름으로 걸려 있다)', () => {
  const router = makeRouter()
  assert.equal(router.resolve({ name: 'ChallengeList' }).fullPath, '/experiments/challenges')
  assert.equal(
    router.resolve({ name: 'ChallengeDetail', params: { id: 3 } }).fullPath,
    '/experiments/challenges/3',
  )
})

test('글 상세·수정은 숫자 id 만 받는다', async () => {
  assert.equal((await go('/community/15')).name, 'PostDetail')
  assert.equal((await go('/community/15/edit')).name, 'PostEdit')
  assert.equal((await go('/community/new')).name, 'PostNew')
  // 글자 경로가 글 상세로 잘못 잡히지 않는다
  assert.equal((await go('/community/abc')).name, 'NotFound')
  assert.equal((await go('/community/12abc')).name, 'NotFound')
  assert.equal((await go('/community/abc/edit')).name, 'NotFound')
  assert.equal((await go('/community')).name, 'CommunityList')
})

test('로그인이 필요한 화면 표시는 그대로다', () => {
  const byName = Object.fromEntries(communityRoutes.filter((r) => r.name).map((r) => [r.name, r]))
  for (const name of ['ChallengeList', 'ChallengeDetail', 'PostNew', 'PostEdit']) {
    assert.equal(byName[name].meta?.auth, true, name)
  }
  assert.equal(byName.PostDetail.meta, undefined)
  // 목록 화면은 누구나 볼 수 있다(meta.auth 없음). backToTop 같은 표시용 meta 는 있어도 된다.
  assert.equal(byName.CommunityList.meta?.auth, undefined)
})

test('챌린지는 커뮤니티 메뉴가 아니라 실험실 메뉴에서 강조된다', () => {
  const lab = MENUS.find((m) => m.label === '실험실')
  const community = MENUS.find((m) => m.label === '커뮤니티')
  for (const path of ['/experiments/challenges', '/experiments/challenges/7']) {
    assert.equal(isMenuActive(lab, path), true, path)
    assert.equal(isMenuActive(community, path), false, path)
    assert.equal(pathMatches(path, COMMUNITY_MATCH), false, path)
  }
})

test('커뮤니티는 펼침 없이 게시판으로 바로 가는 메뉴 링크다', () => {
  const community = MENUS.find((m) => m.label === '커뮤니티')
  assert.equal(community.to, '/community')
  assert.deepEqual(community.match, COMMUNITY_MATCH)
  // 챌린지는 헤더 메뉴에 따로 없다
  assert.equal(
    MENUS.some((m) => m.to.includes('challenges')),
    false,
  )
  for (const path of ['/community', '/community/12', '/community/new', '/community/12/edit']) {
    assert.equal(isMenuActive(community, path), true, path)
  }
  // 다른 메뉴는 커뮤니티 아래 경로에서 강조되지 않는다
  for (const menu of MENUS.filter((m) => m !== community)) {
    assert.equal(isMenuActive(menu, '/community/12'), false, menu.label)
  }
  assert.equal(isMenuActive(community, '/communityx'), false)
})

test('빈 목록 문구: 글이 아직 없으면 첫 글을 유도하고, 조건을 걸었으면 조건을 바꾸게 한다', async () => {
  const { communityEmptyCopy } = await import('../src/features/community/communityEmpty.ts')
  const none = communityEmptyCopy(false)
  assert.match(none.title, /첫 글을 남겨 보세요/)
  assert.doesNotMatch(none.message, /다른 조건/)
  const filtered = communityEmptyCopy(true)
  assert.match(filtered.title, /조건에 맞는 글이 없어요/)
  assert.match(filtered.message, /다른 조건/)
})
