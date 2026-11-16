// 로그인·프로필 화면: 팀원1 / 회원 API: 팀원2
const Placeholder = () => import('@/views/PlaceholderView.vue')

export default [
  { path: '/login', name: 'login', component: Placeholder, meta: { title: '로그인' } },
  { path: '/signup', name: 'signup', component: Placeholder, meta: { title: '회원가입' } },
  { path: '/me', name: 'me', component: Placeholder, meta: { title: '내 정보', requiresAuth: true } },
  { path: '/members/:id', name: 'member', component: Placeholder, meta: { title: '프로필' } },
]
