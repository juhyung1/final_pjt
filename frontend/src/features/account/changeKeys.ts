import type { ProfileForm } from '@/types/user'
import { profileToPayload } from './profileForm.ts'

// 마이페이지·설정의 저장 버튼은 마지막으로 불러오거나 저장한 값과 다를 때만 눌린다. 그 비교에 쓰는 값이다.

/** 서버가 닉네임의 앞뒤 공백을 지우고 저장한다(PATCH /users/me). 같은 모양으로 비교한다. */
export function nicknameKey(nickname: string): string {
  return nickname.trim()
}

/** 보낼 본문 모양으로 비교한다(숫자 칸의 '90' 과 90, 빈 칸과 null 은 같은 값). */
export function profileKey(form: ProfileForm): string {
  return JSON.stringify(profileToPayload(form))
}

/** 관심 직무는 고른 순서가 달라도 같은 값이다. */
export function roleIdsKey(ids: readonly number[]): string {
  return [...ids].sort((a, b) => a - b).join(',')
}
