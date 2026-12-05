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

  return { profile, error }
}
