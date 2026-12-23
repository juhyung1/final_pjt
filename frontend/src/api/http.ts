import axios from 'axios'

import type { ApiError, FieldError } from '@/types/api'
import { isTransientApiError, shouldShowApiErrorToast } from '../utils/apiErrorNotice.ts'
import { requestSettled, requestStarted } from '../utils/pendingRequests.ts'
import { createRequestGuard } from '../features/notification/requestGuard.ts'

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

// 첫 화면 로딩이 데이터가 다 왔는지 알 수 있게 기다리는 요청을 센다. 어댑터는 요청마다 한 번 불리고 반드시 끝나서 수가 어긋나지 않는다.
const send = axios.getAdapter(http.defaults.adapter)
http.defaults.adapter = (config) => {
  requestStarted()
  return send(config).finally(requestSettled)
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

// 화면이 toApiError 로 오류를 읽었다면 그 화면이 직접 안내하는 것이다. 읽은 오류는 여기에 적어 두고 전역 토스트를 건너뛴다.
const handledErrors = new WeakSet<object>()

let lastErrorToastAt: number | null = null

/**
 * 5xx·네트워크 오류인데 화면이 아무 안내도 하지 않을 때만(= 같은 오류를 toApiError 로 읽지 않았을 때만) "일시적인 오류" 토스트를 띄운다.
 * 화면의 catch 는 오류가 던져진 직후 마이크로태스크로 돌기 때문에, 토스트 판단은 다음 태스크(setTimeout 0)로 미룬다.
 * 연달아 실패해도 8초에 한 번만 띄운다. 오프라인이면 상단 띠(AppOfflineBanner)가 알리므로 띄우지 않는다.
 */
function announceTransientError(error: unknown) {
  if (typeof error !== 'object' || error === null) return
  const { config, response, code } = error as {
    config?: { skipErrorToast?: boolean; onRetry?: () => void }
    response?: { status?: number }
    code?: string
  }
  if (config?.skipErrorToast) return
  if (!isTransientApiError(response?.status, code === 'ERR_CANCELED')) return
  setTimeout(async () => {
    if (handledErrors.has(error)) return
    if (typeof navigator !== 'undefined' && !navigator.onLine) return
    const now = Date.now()
    if (!shouldShowApiErrorToast(now, lastErrorToastAt)) return
    lastErrorToastAt = now
    const retry = config?.onRetry
    // 토스트는 화면 쪽 코드(vue)라서 필요할 때 불러온다(이 파일을 vue 없는 node 테스트도 읽는다)
    const { useToast } = await import('../features/notification/composables/useToast.ts')
    useToast().showToast({
      title: '일시적인 오류가 발생했어요',
      action: retry ? { label: '다시 시도', onClick: retry } : undefined,
    })
  }, 0)
}

// 로그인·로그아웃할 때마다 auth store 가 번호를 올린다. 그 전에 보낸 요청의 401 은 이전 세션의 것이라 지금 로그인을 풀지 않는다.
export const authGuard = createRequestGuard()
const sentGeneration = new WeakMap<object, number>()
http.interceptors.request.use((config) => {
  sentGeneration.set(config, authGuard.current())
  return config
})

// 요청 설정에 skipAuthRedirect: true 를 주면 401 이어도 로그인 화면으로 보내지 않는다.
// (세션 확인용 GET /auth/me, 로그인 요청 등 401 이 정상 응답인 호출용)
http.interceptors.response.use(
  (response) => response,
  async (error) => {
    announceTransientError(error)
    const generation = error.config && sentGeneration.get(error.config)
    const isStale = generation !== undefined && !authGuard.isCurrent(generation)
    if (error.response?.status === 401 && !error.config?.skipAuthRedirect && !isStale) {
      // 라우터·스토어와 순환 참조가 생기지 않도록 필요할 때 불러온다.
      const [{ default: router }, { useAuthStore }] = await Promise.all([
        import('@/router'),
        import('@/stores/auth'),
      ])
      // 불러오는 사이에 다시 로그인했을 수도 있다
      if (generation !== undefined && !authGuard.isCurrent(generation)) return Promise.reject(error)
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
  if (typeof error === 'object' && error !== null) handledErrors.add(error)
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
