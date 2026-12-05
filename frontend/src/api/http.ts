import axios from 'axios'

import type { ApiError, FieldError } from '@/types/api'

const baseURL = import.meta.env.VITE_API_BASE_URL ?? '/api'
const useMock = import.meta.env.VITE_USE_MOCK === 'true'

// 백엔드 공통 오류 응답: { code, message, fieldErrors, requestId }
const http = axios.create({
  baseURL,
  withCredentials: true,
  xsrfCookieName: 'XSRF-TOKEN',
  xsrfHeaderName: 'X-XSRF-TOKEN',
  withXSRFToken: true,
})

// 백엔드가 없을 때(VITE_USE_MOCK=true)는 요청을 네트워크로 보내지 않고 mock 이 응답한다.
// 조건이 빌드 시점에 고정되므로 mock 코드는 운영 번들에 들어가지 않는다.
if (useMock) {
  http.defaults.adapter = (config) =>
    import('./mock/adapter').then(({ mockAdapter }) => mockAdapter(config))
}

// POST·PATCH·PUT·DELETE 는 CSRF 쿠키가 있어야 한다. 쿠키가 아직 없으면 먼저 발급받는다(API 명세 GET /auth/csrf).
let csrfPromise = null
function hasCsrfCookie() {
  return document.cookie.split('; ').some((c) => c.startsWith('XSRF-TOKEN='))
}

http.interceptors.request.use(async (config) => {
  const method = (config.method ?? 'get').toLowerCase()
  if (useMock || ['get', 'head', 'options'].includes(method) || hasCsrfCookie()) return config
  csrfPromise ??= axios.get(`${baseURL}/auth/csrf`, { withCredentials: true }).finally(() => {
    csrfPromise = null
  })
  await csrfPromise
  return config
})

// 요청 설정에 skipAuthRedirect: true 를 주면 401 이어도 로그인 화면으로 보내지 않는다.
// (세션 확인용 GET /auth/me, 로그인 요청 등 401 이 정상 응답인 호출용)
http.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response?.status === 401 && !error.config?.skipAuthRedirect) {
      // 라우터·스토어와 순환 참조가 생기지 않도록 필요할 때 불러온다.
      const [{ default: router }, { useAuthStore }] = await Promise.all([
        import('@/router'),
        import('@/stores/auth'),
      ])
      useAuthStore().user = null
      const current = router.currentRoute.value
      if (current.path !== '/login') {
        router.push({ path: '/login', query: { redirect: current.fullPath } })
      }
    }
    return Promise.reject(error)
  },
)

interface ErrorBody {
  code?: string
  message?: string
  fieldErrors?: unknown
  requestId?: string
}

// 서버 응답을 가진 오류(axios 오류, 테스트가 던지는 { response } 객체)에서 상태와 본문을 꺼낸다.
function readResponse(error: unknown): { status: number; data: ErrorBody | undefined } {
  const response =
    typeof error === 'object' && error !== null && 'response' in error
      ? (error as { response?: { status?: number; data?: unknown } }).response
      : undefined
  const data =
    typeof response?.data === 'object' && response.data !== null
      ? (response.data as ErrorBody)
      : undefined
  return { status: response?.status ?? 0, data }
}

/**
 * axios 오류를 화면에서 쓰기 쉬운 형태로 바꾼다.
 * 서버 응답이 없으면(네트워크 오류) status 0, code 'NETWORK_ERROR'.
 */
export function toApiError(error: unknown): ApiError {
  const { status, data } = readResponse(error)
  return {
    status,
    code: data?.code ?? (status ? 'UNKNOWN' : 'NETWORK_ERROR'),
    message:
      data?.message ??
      (status
        ? [502, 503, 504].includes(status)
          ? '서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.'
          : '요청을 처리하지 못했어요.'
        : '서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.'),
    fieldErrors: Array.isArray(data?.fieldErrors) ? (data.fieldErrors as FieldError[]) : [],
    requestId: data?.requestId ?? null,
  }
}

/** fieldErrors 배열을 { 필드명: 사유 } 로 바꿔 BaseInput 의 error 에 넘기기 쉽게 한다. */
export function fieldErrorMap(fieldErrors: FieldError[] = []): Record<string, string> {
  return Object.fromEntries(fieldErrors.map((e) => [e.field, e.reason]))
}

export default http
