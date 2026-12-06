import type { RouteRecordRaw } from 'vue-router'

// S-33 GitHub 연결(JL16b). 회원 전용이다. 승인 뒤 서버가 `/github?result=…` 로 보내므로 경로가 바뀌면 백엔드 GithubOAuthService 도 함께 바꾼다.
// 경로 규칙을 노드 테스트로 확인하려고 index.js 에서 분리했다(scheduleRoutes.ts 와 같은 방식).
export const githubRoutes: RouteRecordRaw[] = [
  {
    path: '/github',
    name: 'GithubConnect',
    component: () => import('@/views/github/GithubConnectView.vue'),
    meta: { auth: true },
  },
]
