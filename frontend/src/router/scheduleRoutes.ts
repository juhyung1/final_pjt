import type { RouteRecordRaw } from 'vue-router'

// S-34 내 일정(JL20). 회원 전용이다. 경로 규칙을 노드 테스트로 확인하려고 index.js 에서 분리했다(coverLetterRoutes.ts 와 같은 방식).
export const scheduleRoutes: RouteRecordRaw[] = [
  {
    path: '/schedules',
    name: 'Schedules',
    component: () => import('@/views/schedule/ScheduleView.vue'),
    meta: { auth: true, footer: 'notice', tint: true },
  },
]
