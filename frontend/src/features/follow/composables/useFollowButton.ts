import { ref, type Ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { followUser, unfollowUser } from '@/api/follows'
import { toApiError } from '@/api/http'
import { useToast } from '@/features/notification/composables/useToast'
import { useAuthStore } from '@/stores/auth'
import type { PublicProfile } from '@/types/user'
import { toggleFollow } from '../followFlows'

/**
 * 공개 프로필(S-04)의 팔로우 버튼. 누르면 팔로워 수와 버튼 글자를 먼저 바꾸고(낙관적 업데이트), 서버가 거절하면 되돌린다.
 * 비로그인이면 로그인 화면으로 보내고(돌아올 주소 포함), 이미 팔로우한 회원(409)이면 안내 토스트 뒤 목록을 새로 불러온다.
 * onChanged: 팔로우 상태가 서버와 맞춰진 뒤(성공·409) 팔로워 목록을 다시 읽으라고 알린다.
 */
export function useFollowButton(profile: Ref<PublicProfile | null>, onChanged: () => void) {
  const auth = useAuthStore()
  const route = useRoute()
  const router = useRouter()
  const { showToast } = useToast()
  const pending = ref(false)

  async function toggle() {
    const target = profile.value
    if (!target || pending.value || target.me) return
    if (!auth.isLoggedIn) {
      await router.push({ path: '/login', query: { redirect: route.fullPath } })
      return
    }
    pending.value = true
    const result = await toggleFollow({
      current: { following: Boolean(target.following), followerCount: target.followerCount ?? 0 },
      wantFollow: !target.following,
      follow: () => followUser(target.id),
      unfollow: () => unfollowUser(target.id),
      apply: (state) => {
        target.following = state.following
        target.followerCount = state.followerCount
      },
      errorCode: (error) => toApiError(error).code,
    })
    pending.value = false
    if (result.outcome === 'already') {
      showToast({
        title: '이미 팔로우한 회원이에요',
        description: '팔로우 목록을 새로 불러왔어요',
        icon: 'follow',
        placement: 'content',
      })
    } else if (result.outcome === 'failed') {
      showToast({
        title: '팔로우를 처리하지 못했어요',
        description: toApiError(result.error).message,
        icon: 'ai-fail',
        placement: 'content',
      })
    }
    if (result.outcome !== 'failed') onChanged()
  }

  return { pending, toggle }
}
