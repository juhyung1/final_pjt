import type { RouteRecordRaw } from 'vue-router'

// 커뮤니티·챌린지 경로. 챌린지는 커뮤니티 아래로 옮겼다 (12/04 회의).
// 글 상세·수정은 숫자 id 만 받아서 /community/challenges 같은 글자 경로와 겹치지 않게 한다.
// 옛 주소(/challenges, /challenges/:id)는 북마크가 깨지지 않게 새 주소로 보낸다.
export const communityRoutes: RouteRecordRaw[] = [
  {
    path: '/community',
    name: 'CommunityList',
    component: () => import('@/views/community/CommunityListView.vue'),
  },
  {
    path: '/community/new',
    name: 'PostNew',
    component: () => import('@/views/community/PostFormView.vue'),
    meta: { auth: true },
  },
  {
    path: '/community/:id(\\d+)',
    name: 'PostDetail',
    component: () => import('@/views/community/PostDetailView.vue'),
  },
  {
    path: '/community/:id(\\d+)/edit',
    name: 'PostEdit',
    component: () => import('@/views/community/PostFormView.vue'),
    meta: { auth: true },
  },
  {
    path: '/community/challenges',
    name: 'ChallengeList',
    component: () => import('@/views/challenge/ChallengeListView.vue'),
    meta: { auth: true },
  },
  {
    path: '/community/challenges/:id',
    name: 'ChallengeDetail',
    component: () => import('@/views/challenge/ChallengeDetailView.vue'),
    meta: { auth: true },
  },
  {
    path: '/challenges',
    redirect: (to) => ({ path: '/community/challenges', query: to.query, hash: to.hash }),
  },
  {
    path: '/challenges/:id',
    redirect: (to) => ({
      path: `/community/challenges/${to.params.id}`,
      query: to.query,
      hash: to.hash,
    }),
  },
]
