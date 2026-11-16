import axios from 'axios'

/**
 * 모든 API 호출은 이 인스턴스를 쓴다 (docs/conventions.md).
 * - 쿠키(JWT) 자동 전송, XSRF-TOKEN 쿠키 → X-XSRF-TOKEN 헤더 자동 첨부
 * - 401(UNAUTHENTICATED)이면 /auth/refresh 를 한 번 호출하고 원 요청 재시도
 * - 오류는 error.apiError 에 공통 오류 본문 { status, code, message, fieldErrors, path }
 */
const http = axios.create({
  baseURL: '/api',
  withCredentials: true,
  xsrfCookieName: 'XSRF-TOKEN',
  xsrfHeaderName: 'X-XSRF-TOKEN',
  timeout: 25000,
})

let onAuthFailure = () => {}
export function setAuthFailureHandler(fn) {
  onAuthFailure = fn
}

let refreshing = null // 동시에 여러 요청이 401이어도 refresh는 한 번만

http.interceptors.response.use(
  (res) => res,
  async (error) => {
    const { config, response } = error
    error.apiError = response?.data ?? {
      status: 0,
      code: 'NETWORK_ERROR',
      message: '서버에 연결할 수 없습니다.',
      fieldErrors: [],
    }

    const isAuthCall = config?.url?.startsWith('/auth/')
    if (response?.status === 401 && response.data?.code === 'UNAUTHENTICATED' && !config._retried && !isAuthCall) {
      config._retried = true
      try {
        refreshing ??= http.post('/auth/refresh').finally(() => { refreshing = null })
        await refreshing
        return http(config)
      } catch {
        onAuthFailure()
      }
    }
    return Promise.reject(error)
  },
)

export function fetchCsrf() {
  return http.get('/auth/csrf').catch(() => {})
}

export default http
