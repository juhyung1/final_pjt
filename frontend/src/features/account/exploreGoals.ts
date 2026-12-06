import type { ExploreGoal, ExploreGoalField } from '@/types/user'

// 탐색 목표(user_profile.explore_goal) 선택지. 서버는 이 세 값과 null만 받는다 (PUT /api/users/me/profile, 400 INVALID_EXPLORE_GOAL).
// 표시 문구는 제안이다(확인 필요). 값은 ERD v1.3과 같다.
export const EXPLORE_GOALS: ExploreGoal[] = [
  { value: 'BROAD', label: '여러 직무를 넓게 살펴보기' },
  { value: 'COMPARE', label: '관심 직무 몇 개를 비교하기' },
  { value: 'PREPARE', label: '정한 직무 지원 준비하기' },
]

// 저장된 값을 선택칸에 넣을 값으로 바꾼다. 검사 전에 자유 입력으로 저장된 값은 선택지에 없으므로 비우고(저장 때 null), 옛 값을 따로 돌려준다.
export function toExploreGoalField(value: string | null | undefined): ExploreGoalField {
  if (value == null || value === '') return { value: '', legacy: null }
  if (EXPLORE_GOALS.some((goal) => goal.value === value)) return { value, legacy: null }
  return { value: '', legacy: value }
}
