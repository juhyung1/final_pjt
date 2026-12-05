import 'axios'

// 요청 설정에 skipAuthRedirect: true 를 주면 401 이어도 로그인 화면으로 보내지 않는다. (api/http.ts)
declare module 'axios' {
  interface AxiosRequestConfig {
    skipAuthRedirect?: boolean
  }
}
