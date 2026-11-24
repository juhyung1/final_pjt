import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import seasonRoutes from './routes/season'
import recipeRoutes from './routes/recipe'
import memberRoutes from './routes/member'
import challengeRoutes from './routes/challenge'
import communityRoutes from './routes/community'

// 기능별 라우트는 routes/<기능>.js 에 추가하고 여기서는 import만 한다 (충돌 방지)
const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', redirect: '/map' },
    ...seasonRoutes,
    ...recipeRoutes,
    ...memberRoutes,
    ...challengeRoutes,
    ...communityRoutes,
    { path: '/:pathMatch(.*)*', name: 'not-found', component: () => import('@/views/NotFoundView.vue'), meta: { title: '페이지를 찾을 수 없음' } },
  ],
  scrollBehavior: () => ({ top: 0 }),
})

// meta.requiresAuth: 로그인 필요, meta.requiresAdmin: 운영자 전용, meta.guestOnly: 로그인하면 볼 필요 없는 화면
router.beforeEach(async (to) => {
  const auth = useAuthStore()
  if (!auth.restored) {
    // 첫 확인은 기다린다. 서버가 꺼져 확인하지 못한 뒤의 재확인은 이동을 막지 않게 뒤에서 하고,
    // 서버가 돌아와 로그인이 확인되면 헤더와 화면(auth.user를 보는 곳)이 알아서 바뀐다
    if (auth.restoreTried) auth.restore()
    else await auth.restore()
  }
  // 서버가 꺼져 로그인 여부를 모르면 로그인 화면으로 보내지 않는다. 화면이 서버 연결 오류를 보여 준다
  if (!auth.restored) return true

  if ((to.meta.requiresAuth || to.meta.requiresAdmin) && !auth.isLoggedIn) {
    return { name: 'login', query: { redirect: to.fullPath } }
  }
  if (to.meta.requiresAdmin && !auth.isAdmin) {
    return { name: 'map' }
  }
  if (to.meta.guestOnly && auth.isLoggedIn) {
    return { name: 'map' }
  }
  return true
})

// 브라우저 탭 제목: 라우트 meta.title을 앞에 붙인다 (없으면 사이트 이름만)
// 취소된 이동(예: 작성 중 '나갈까요?'에서 취소)은 화면이 그대로라 제목도 바꾸지 않는다
const SITE_NAME = '제철 한 상'
router.afterEach((to, from, failure) => {
  if (failure) return
  document.title = to.meta.title ? `${to.meta.title} | ${SITE_NAME}` : SITE_NAME
})

export default router
