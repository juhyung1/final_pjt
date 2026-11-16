// 운영·상세: 팀원1 / 참여·달성도: 팀원2
const Placeholder = () => import('@/views/PlaceholderView.vue')

export default [
  { path: '/challenges', name: 'challenges', component: Placeholder, meta: { title: '챌린지' } },
  { path: '/challenges/new', name: 'challenge-new', component: Placeholder, meta: { title: '챌린지 등록', requiresAdmin: true } },
  { path: '/challenges/:id', name: 'challenge', component: Placeholder, meta: { title: '챌린지 상세' } },
]
