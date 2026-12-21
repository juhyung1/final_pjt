import { safeRedirect } from './redirect.ts'

/**
 * 로그인 전용 접근(12/21 QA, WT-07). 비회원은 meta.public 인 화면만 볼 수 있고, 나머지는 로그인 화면으로 보낸다.
 * 공개 화면: 첫 화면(/welcome), 로그인·회원가입, 하단 안내 글(약관 등), 공유 링크(/shared/:token), 권한 없음, 없는 경로.
 * "공개를 적는" 방식이라 새 화면을 추가하면 기본이 잠금이다(meta 를 깜빡해도 비회원에게 열리지 않는다).
 */

/** 비회원도 볼 수 있는 화면인가. */
export function isPublicRoute(meta: Record<string, unknown>): boolean {
  return meta.public === true
}

/**
 * 비회원이 공개가 아닌 화면에 오면 보낼 로그인 주소. 열어도 되면 null.
 * 돌아올 곳(redirect)은 같은 사이트 경로만 붙인다(safeRedirect).
 */
export function loginGateTarget(
  meta: Record<string, unknown>,
  isLoggedIn: boolean,
  fullPath: string,
): { path: string; query?: { redirect: string } } | null {
  if (isLoggedIn || isPublicRoute(meta)) return null
  const redirect = safeRedirect(fullPath, '')
  return redirect && redirect !== '/' ? { path: '/login', query: { redirect } } : { path: '/login' }
}
