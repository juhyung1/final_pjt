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

export const SERVER_UNAVAILABLE_MESSAGE = '서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.'

/** 서버가 꺼졌거나(응답 없음) 프록시·nginx가 대신 답한 5xx인지: 로그인 여부를 판단할 수 없는 상태 */
export function isServerUnavailable(apiError) {
  const status = apiError?.status ?? 0
  return status === 0 || status >= 500
}

/**
 * 공통 오류 본문으로 맞춘다. 우리 서버가 아닌 곳(개발 프록시·nginx)이 답하면 본문이 비었거나 HTML이라
 * 상태 코드만 살리고, 연결 문제(응답 없음·5xx)면 안내 문구를 붙인다. 그 밖엔 message 없이 → 화면의 기본 문구
 */
function toApiError(response) {
  const body = response?.data
  if (body && typeof body === 'object' && 'code' in body) return body
  const status = response?.status ?? 0
  const down = isServerUnavailable({ status })
  return {
    status,
    code: status === 0 ? 'NETWORK_ERROR' : down ? 'SERVER_UNAVAILABLE' : 'UNKNOWN',
    message: down ? SERVER_UNAVAILABLE_MESSAGE : undefined,
    fieldErrors: [],
  }
}

http.interceptors.response.use(
  (res) => res,
  async (error) => {
    const { config, response } = error
    error.apiError = toApiError(response)

    const isAuthCall = config?.url?.startsWith('/auth/')
    if (response?.status === 401 && response.data?.code === 'UNAUTHENTICATED' && !config._retried && !isAuthCall) {
      config._retried = true
      try {
        refreshing ??= http.post('/auth/refresh').finally(() => { refreshing = null })
        await refreshing
        return http(config)
      } catch (refreshError) {
        // 재발급이 서버 문제로 실패한 건 로그인 만료가 아니므로 로그아웃시키지 않는다
        if (!isServerUnavailable(refreshError.apiError)) onAuthFailure()
      }
    }
    return Promise.reject(error)
  },
)

export function fetchCsrf() {
  return http.get('/auth/csrf').catch(() => {})
}

export default http
