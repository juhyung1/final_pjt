import { computed, ref, watch, type Ref } from 'vue'
import { toApiError } from '@/api/http'
import { canInviteToTeam, getMyTeam, inviteToTeam, teamErrorMessage } from '@/api/teams'
import { useToast } from '@/features/notification/composables/useToast'
import type { Team } from '@/types/team'
import type { PublicProfile } from '@/types/user'

/** 공개 프로필의 "팀 초대". 내가 팀에 있고 상대가 우리 팀이 아닐 때만 보인다. 상대는 알림에서 수락·거절한다. */
export function useTeamInvite(profile: Ref<PublicProfile | null>) {
  const team = ref<Team | null>(null)
  const pending = ref(false)
  const invitedId = ref<number | null>(null)
  const { showToast } = useToast()

  watch(
    () => profile.value?.id,
    async (id) => {
      invitedId.value = null
      if (id === undefined || profile.value?.me) return
      try {
        team.value = await getMyTeam()
      } catch (e) {
        toApiError(e) // 못 읽으면 버튼만 안 보인다
        team.value = null
      }
    },
    { immediate: true },
  )

  const canInvite = computed(
    () => !!profile.value && !profile.value.me && canInviteToTeam(team.value, profile.value.id),
  )
  const isInvited = computed(
    () => invitedId.value !== null && invitedId.value === profile.value?.id,
  )

  async function invite() {
    const target = profile.value
    if (!target || pending.value) return
    pending.value = true
    try {
      await inviteToTeam(target.id)
      invitedId.value = target.id
      showToast({
        title: '팀 초대를 보냈어요',
        description: `${target.nickname}님이 알림에서 수락하면 팀원이 돼요`,
        placement: 'content',
      })
    } catch (e) {
      const err = toApiError(e)
      if (err.code === 'ALREADY_INVITED') invitedId.value = target.id
      showToast({ title: teamErrorMessage(err), placement: 'content' })
    } finally {
      pending.value = false
    }
  }

  return { canInvite, isInvited, pending, invite }
}
