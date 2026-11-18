/**
 * 로그인 후 돌아갈 경로. 같은 사이트 안의 경로(/로 시작, //로 시작하지 않음)만 허용한다.
 * 외부 주소로 보내는 오픈 리다이렉트를 막기 위함.
 */
export function safeRedirect(value, fallback = '/map') {
  return typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') ? value : fallback
}

/** 서버 오류의 fieldErrors 를 { field: reason } 으로 */
export function fieldErrorMap(apiError) {
  return Object.fromEntries((apiError?.fieldErrors ?? []).map((f) => [f.field, f.reason]))
}
