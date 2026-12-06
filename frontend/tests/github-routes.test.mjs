import assert from 'node:assert/strict'
import test from 'node:test'
import { createMemoryHistory, createRouter } from 'vue-router'
import { githubRoutes } from '../src/router/githubRoutes.ts'

// 화면(.vue)은 노드에서 불러올 수 없어서 빈 컴포넌트로 바꿔 경로 규칙만 확인한다.
// 서버가 승인 뒤 보내는 `/github?result=…` 주소가 이 경로와 맞아야 한다(백엔드 GithubOAuthService.CallbackResult).
const stub = { render: () => null }
function makeRouter() {
  const routes = githubRoutes.map((r) => ({ ...r, component: stub }))
  routes.push({ path: '/:pathMatch(.*)*', name: 'NotFound', component: stub })
  return createRouter({ history: createMemoryHistory(), routes })
}

test('/github 은 회원 전용 S-33 이고 승인 결과 쿼리를 그대로 들고 온다', async () => {
  const router = makeRouter()
  await router.push('/github?result=error&reason=ACCOUNT_IN_USE')
  const route = router.currentRoute.value
  assert.equal(route.name, 'GithubConnect')
  assert.equal(route.meta.auth, true)
  assert.deepEqual({ ...route.query }, { result: 'error', reason: 'ACCOUNT_IN_USE' })
})

test('이 파일은 /github 경로 하나만 등록한다', () => {
  assert.deepEqual(
    githubRoutes.map((r) => r.path),
    ['/github'],
  )
})
