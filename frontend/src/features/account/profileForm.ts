import type { ProfileForm, ProfilePayload, UserProfile } from '@/types/user'
import { toExploreGoalField } from './exploreGoals.ts'

/** 프로필 입력의 빈 값. 숫자 칸의 빈 칸은 '' 이다. */
export function emptyProfileForm(): ProfileForm {
  return {
    weeklyMinutes: '',
    exploreGoal: '',
    projectName: '',
    projectEndDate: '',
    currentRole: '',
  }
}

/**
 * 서버가 준 프로필을 입력칸 값으로 바꾼다. 선택지 밖의 옛 탐색 목표는 그대로 다시 보내면 400 이라 비우고 legacy 로 알려 준다.
 */
export function profileToForm(profile: UserProfile): { form: ProfileForm; legacyGoal: string } {
  const goal = toExploreGoalField(profile.exploreGoal)
  return {
    form: {
      weeklyMinutes: profile.weeklyMinutes ?? '',
      exploreGoal: goal.value,
      projectName: profile.projectName ?? '',
      projectEndDate: profile.projectEndDate ?? '',
      currentRole: profile.currentRole ?? '',
    },
    legacyGoal: goal.legacy ?? '',
  }
}

/** 입력칸 값을 PUT /users/me/profile 본문으로. 비운 숫자 칸·종료일은 null 이다. */
export function profileToPayload(form: ProfileForm): ProfilePayload {
  return {
    weeklyMinutes: form.weeklyMinutes === '' ? null : Number(form.weeklyMinutes),
    exploreGoal: form.exploreGoal,
    projectName: form.projectName,
    projectEndDate: form.projectEndDate || null,
    currentRole: form.currentRole,
  }
}
