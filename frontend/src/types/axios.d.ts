import 'axios'

// 요청 설정에 skipAuthRedirect: true 를 주면 401 이어도 로그인 화면으로 보내지 않는다. (api/http.ts)
// skipErrorToast: true 는 5xx·네트워크 오류여도 전역 "일시적인 오류" 토스트를 띄우지 않는다(화면이 직접 안내하는 요청).
// onRetry 를 주면 그 토스트에 "다시 시도" 버튼이 붙어 이 함수를 부른다(없으면 버튼 없음).
declare module 'axios' {
  interface AxiosRequestConfig {
    skipAuthRedirect?: boolean
    skipErrorToast?: boolean
    onRetry?: () => void
  }
}
