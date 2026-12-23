import type { RouteRecordRaw } from 'vue-router'

// S-35 공고 맞춤 자소서 초안·첨삭. 로그인이 필요하다. 탭은 ?tab=draft(기본)·review 로 고른다.
// 경로 규칙을 노드 테스트로 확인하려고 index.js 에서 분리했다.
export const coverLetterRoutes: RouteRecordRaw[] = [
  // 내 자소서 목록(12/23). 저장한 글과 AI 초안을 공고마다 한 줄로 모은다.
  {
    path: '/cover-letters',
    name: 'CoverLetterList',
    component: () => import('@/views/job/CoverLetterListView.vue'),
    meta: { auth: true },
  },
  {
    path: '/postings/:id(\\d+)/cover-letter',
    name: 'CoverLetter',
    component: () => import('@/views/job/CoverLetterView.vue'),
    meta: { auth: true, footer: 'notice', tint: true, stickyBar: true },
  },
]
