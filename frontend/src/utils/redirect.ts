/**
 * 로그인 뒤 돌아갈 경로(?redirect=)를 검사한다. 같은 사이트 안의 경로만 허용한다.
 * "/" 로 시작해야 하고, "//evil.com"·"/\evil.com" 같은 다른 사이트 주소와 /login 으로 되돌아가는 값은 막는다.
 * 통과하지 못하면 fallback 을 돌려준다.
 */
export function safeRedirect(value: unknown, fallback = '/'): string {
  const raw = Array.isArray(value) ? value[0] : value
  if (typeof raw !== 'string' || !raw.startsWith('/')) return fallback
  if (raw.startsWith('//') || raw.startsWith('/\\') || hasControlChar(raw)) return fallback
  const path = raw.split(/[?#]/)[0]
  if (path === '/login' || path.startsWith('/login/')) return fallback
  return raw
}

// 줄바꿈 같은 제어 문자(코드 31 이하)가 들어 있는 값은 주소로 쓰지 않는다
function hasControlChar(value: string): boolean {
  return [...value].some((ch) => ch.charCodeAt(0) < 32)
}
