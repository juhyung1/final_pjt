import { shallowRef } from 'vue'
import type { Team } from '@/types/team'

/**
 * 팀 화면 밖(알림 창)에서 초대를 수락해 막 합류한 팀. 이미 팀 화면에 있으면 같은 주소로 가도 화면이 새로 만들어지지 않아,
 * useTeamPage 가 이 값이 바뀌는 것을 보고 바로 팀 정보로 바꾼다.
 */
export const joinedTeam = shallowRef<Team | null>(null)
