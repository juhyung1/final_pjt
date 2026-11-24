// 로그인·가입·내 정보 (docs/api-contract.md 1장)
export default [
  { path: '/login', name: 'login', component: () => import('@/views/member/LoginView.vue'), meta: { title: '로그인', guestOnly: true } },
  { path: '/signup', name: 'signup', component: () => import('@/views/member/SignupView.vue'), meta: { title: '회원가입', guestOnly: true } },
  { path: '/me', name: 'me', component: () => import('@/views/member/MeView.vue'), meta: { title: '내 정보', requiresAuth: true } },
  { path: '/members/:id(\\d+)', name: 'member', component: () => import('@/views/member/MemberProfileView.vue'), meta: { title: '프로필', nav: 'board' } },
]
