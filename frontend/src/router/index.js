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
    { path: '/:pathMatch(.*)*', name: 'not-found', component: () => import('@/views/NotFoundView.vue') },
  ],
  scrollBehavior: () => ({ top: 0 }),
})

// meta.requiresAuth: 로그인 필요, meta.requiresAdmin: 운영자 전용, meta.guestOnly: 로그인하면 볼 필요 없는 화면
router.beforeEach(async (to) => {
  const auth = useAuthStore()
  if (!auth.restored) await auth.restore()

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

export default router
