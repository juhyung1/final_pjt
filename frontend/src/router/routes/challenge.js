// 챌린지 (docs/api-contract.md 7장) — 운영·상세·참여·달성도
export default [
  { path: '/challenges', name: 'challenges', component: () => import('@/views/challenge/ChallengeListView.vue'), meta: { title: '챌린지', nav: 'challenges' } },
  { path: '/challenges/new', name: 'challenge-new', component: () => import('@/views/challenge/ChallengeFormView.vue'), meta: { title: '챌린지 등록', nav: 'challenges', requiresAdmin: true } },
  { path: '/challenges/:id(\\d+)', name: 'challenge', component: () => import('@/views/challenge/ChallengeDetailView.vue'), meta: { title: '챌린지 상세', nav: 'challenges' } },
]
