import assert from 'node:assert/strict'
import test from 'node:test'
import { createMemoryHistory, createRouter } from 'vue-router'
import { communityRoutes } from '../src/router/communityRoutes.ts'

// 화면(.vue)은 노드에서 불러올 수 없어서 빈 컴포넌트로 바꿔 경로 규칙만 확인한다.
const stub = { render: () => null }
function makeRouter() {
  const routes = communityRoutes.map((r) => (r.component ? { ...r, component: stub } : r))
  routes.push({ path: '/:pathMatch(.*)*', name: 'NotFound', component: stub })
  return createRouter({ history: createMemoryHistory(), routes })
}
async function go(path) {
  const router = makeRouter()
  await router.push(path)
  return router.currentRoute.value
}

test('챌린지 새 주소: 목록과 상세', async () => {
  assert.equal((await go('/community/challenges')).name, 'ChallengeList')
  const detail = await go('/community/challenges/7')
  assert.equal(detail.name, 'ChallengeDetail')
  assert.equal(detail.params.id, '7')
})

test('챌린지 옛 주소는 새 주소로 보내고 쿼리·해시를 지킨다', async () => {
  const list = await go('/challenges?tab=done#top')
  assert.equal(list.fullPath, '/community/challenges?tab=done#top')
  assert.equal(list.name, 'ChallengeList')
  const detail = await go('/challenges/12')
  assert.equal(detail.fullPath, '/community/challenges/12')
  assert.equal(detail.name, 'ChallengeDetail')
})

test('이름 있는 경로가 새 주소를 만든다 (화면 안 링크가 이름으로 걸려 있다)', () => {
  const router = makeRouter()
  assert.equal(router.resolve({ name: 'ChallengeList' }).fullPath, '/community/challenges')
  assert.equal(
    router.resolve({ name: 'ChallengeDetail', params: { id: 3 } }).fullPath,
    '/community/challenges/3',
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
  assert.equal(byName.CommunityList.meta, undefined)
})
