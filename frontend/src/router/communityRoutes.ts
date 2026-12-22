import type { RouteRecordRaw } from 'vue-router'

// 커뮤니티·챌린지 경로. 챌린지는 헤더의 커뮤니티 메뉴에서 빼고 실험실(/experiments) 안 탭으로 둔다 (12/07 제안, 팀 합의 후 확정).
// 실험실 메뉴는 이미 /experiments 접두사로 강조되어 메뉴 코드를 더 고칠 필요가 없다.
// /experiments/challenges 는 고정 글자 경로라 /experiments/:id 보다 먼저 맞는다 (/experiments/proposals 와 같은 방식).
// 글 상세·수정은 숫자 id 만 받는다.
// 옛 주소(/challenges, /community/challenges 와 각 :id)는 북마크가 깨지지 않게 새 주소로 한 번에 보낸다 (연쇄 redirect 없음).
const OLD_CHALLENGE_PATHS = ['/challenges', '/community/challenges']

export const communityRoutes: RouteRecordRaw[] = [
  {
    path: '/community',
    name: 'CommunityList',
    component: () => import('@/views/community/CommunityListView.vue'),
    meta: { backToTop: true },
  },
  {
    path: '/community/new',
    name: 'PostNew',
    component: () => import('@/views/community/PostFormView.vue'),
    meta: { auth: true, stickyBar: true },
  },
  // 내 활동(12/21 QA): 사이드바 "내 활동"에서 들어온다. 고정 글자 경로라 숫자만 받는 글 상세와 겹치지 않는다
  {
    path: '/community/activity',
    name: 'CommunityActivity',
    component: () => import('@/views/community/CommunityActivityView.vue'),
    meta: { auth: true, backToTop: true },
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
    meta: { auth: true, stickyBar: true },
  },
  {
    path: '/experiments/challenges',
    name: 'ChallengeList',
    // 내 실험(router/index.ts)과 같은 화면을 쓴다. 그래야 탭을 오갈 때 화면 전환이 없다.
    component: () => import('@/views/record/LabView.vue'),
    meta: { auth: true, backToTop: true },
  },
  {
    path: '/experiments/challenges/:id',
    name: 'ChallengeDetail',
    component: () => import('@/views/challenge/ChallengeDetailView.vue'),
    meta: { auth: true },
  },
  ...OLD_CHALLENGE_PATHS.flatMap((from): RouteRecordRaw[] => [
    {
      path: from,
      redirect: (to) => ({ path: '/experiments/challenges', query: to.query, hash: to.hash }),
    },
    {
      path: `${from}/:id`,
      redirect: (to) => ({
        path: `/experiments/challenges/${to.params.id}`,
        query: to.query,
        hash: to.hash,
      }),
    },
  ]),
]
