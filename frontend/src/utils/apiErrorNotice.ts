// API 오류 중 "일시적인 서버·네트워크 문제" 로 전역 토스트를 띄울 것만 가린다.
// 요청 설정의 skipErrorToast: true 를 주면 그 화면이 오류를 직접 보여 주므로 토스트를 띄우지 않는다.
export const API_ERROR_TOAST_DEDUPE_MS = 8000

/** 5xx 이거나(서버 응답이 있었는데 서버 쪽 문제) 응답 자체가 없는 네트워크 오류. 취소된 요청은 제외한다. */
export function isTransientApiError(status: number | undefined, isCanceled = false): boolean {
  if (isCanceled) return false
  if (status === undefined || status === 0) return true
  return status >= 500
}

/** 같은 종류 토스트를 짧은 시간에 여러 번 띄우지 않는다. lastShownAt 이 없으면 항상 띄운다. */
export function shouldShowApiErrorToast(
  now: number,
  lastShownAt: number | null,
  windowMs = API_ERROR_TOAST_DEDUPE_MS,
): boolean {
  return lastShownAt === null || now - lastShownAt >= windowMs
}
