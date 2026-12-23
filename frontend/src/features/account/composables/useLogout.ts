import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useToast } from '@/features/notification/composables/useToast'
import { useAuthStore } from '@/stores/auth'

/** 로그아웃 버튼(계정 메뉴·모바일 메뉴·설정)이 같이 쓴다. 성공하면 로그인 화면으로 가고, 실패하면 머문 채 다시 시도하게 한다. */
export function useLogout() {
  const auth = useAuthStore()
  const router = useRouter()
  const { showToast } = useToast()
  const loggingOut = ref(false)

  async function logout() {
    if (loggingOut.value) return
    loggingOut.value = true
    try {
      await auth.logout()
    } catch {
      showToast({
        title: '로그아웃하지 못했어요',
        description: '아직 로그인된 상태예요. 연결을 확인하고 다시 시도해 주세요.',
        action: { label: '다시 시도', onClick: () => void logout() },
      })
      return
    } finally {
      loggingOut.value = false
    }
    await router.replace('/login')
  }

  return { loggingOut, logout }
}
