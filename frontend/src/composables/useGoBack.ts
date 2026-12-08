import { useRouter } from 'vue-router'

// "이전 화면" 버튼용: 이 사이트 안에서 온 기록이 있으면 router.back(), 새 탭·북마크로 바로 들어와 돌아갈 곳이 없으면 홈으로 간다.
// vue-router 는 history.state.back 에 직전 경로를 적어 두므로 외부 사이트에서 막 들어온 경우(null)를 구분할 수 있다.
export function useGoBack() {
  const router = useRouter()
  return function goBack() {
    const hasPrevious = window.history.length > 1 && window.history.state?.back != null
    if (hasPrevious) router.back()
    else void router.push({ name: 'Home' })
  }
}
