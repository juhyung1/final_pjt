import { ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { toApiError } from '@/api/http'
import { getPublicProfile } from '@/api/users'
import type { PublicProfile } from '@/types/user'

/** S-04 공개 프로필. 주소의 :id 가 바뀌면 다시 불러온다(사용자 프로필에서 다른 사용자로 이동). */
export function usePublicProfile() {
  const route = useRoute()
  const profile = ref<PublicProfile | null>(null)
  const error = ref('')

  watch(
    () => route.params.id,
    async (id) => {
      profile.value = null
      error.value = ''
      if (typeof id !== 'string') return
      try {
        profile.value = await getPublicProfile(id)
      } catch (e) {
        error.value = toApiError(e).message
      }
    },
    { immediate: true },
  )

  /** 팔로우 뒤 서버의 팔로워·팔로잉 수와 팔로우 상태로 맞춘다(낙관적 값이 어긋났을 때 바로잡는다). */
  async function refreshFollow() {
    const id = route.params.id
    if (typeof id !== 'string' || !profile.value) return
    try {
      const fresh = await getPublicProfile(id)
      if (!profile.value || profile.value.id !== fresh.id) return
      profile.value.following = fresh.following
      profile.value.followerCount = fresh.followerCount
      profile.value.followingCount = fresh.followingCount
    } catch {
      // 못 읽어도 지금 보이는 값을 그대로 둔다.
    }
  }

  return { profile, error, refreshFollow }
}
