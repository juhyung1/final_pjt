// JL16b GitHub 계정 연결(S-33) 규칙: 문구, 승인 결과 쿼리 읽기, 응답 정리, 이동 대상 판단. 순수 함수와 상수만 둔다(Vue·네트워크 코드 없음).
// 서버 규칙은 백엔드 GithubConnectionController·GithubOAuthService 를 따른다(API 명세 v1.3 2.17절).
// 토큰은 서버에도 저장하지 않으므로 화면이 다루는 값은 로그인 이름과 연결 시각뿐이다.

import type {
  GithubBanner,
  GithubConnection,
  GithubError,
  GithubNavigationTarget,
  RawGithubConnection,
} from '@/types/github'

/** 화면 위쪽 안내: 무엇을 읽고 무엇을 저장하는가. */
export const GITHUB_PRIVACY_NOTE = '토큰은 저장하지 않아요. 공개 정보만 읽어요.'
export const GITHUB_PRIVACY_DETAIL =
  '연결할 때 GitHub 계정의 로그인 이름만 확인해 저장해요. 비공개 저장소나 쓰기 권한은 요청하지 않아요. 붙여 둔 GitHub 링크는 연결과 상관없이 쓸 수 있어요.'
export const GITHUB_NOT_CONFIGURED_MESSAGE =
  'GitHub 연결은 아직 준비 중이에요. 링크는 직접 붙일 수 있어요.'
export const GITHUB_MOCK_BAND = '모의 연결(실제 GitHub 아님)'
export const GITHUB_MOCK_BAND_DETAIL =
  '서버 없이 화면 흐름만 확인하는 모드예요. 연결 정보는 새로고침하면 사라져요.'
export const GITHUB_DISCONNECT_CONFIRM =
  '연결을 해제하면 이 서비스에 저장된 GitHub 계정 정보(로그인 이름)를 지워요. 붙여 둔 GitHub 링크는 그대로 남아요.\n' +
  'GitHub 쪽 승인까지 완전히 취소하려면 GitHub 설정의 "승인된 앱"에서 이 앱을 직접 취소해 주세요.'
export const GITHUB_GENERIC_ERROR = 'GitHub 연결을 처리하지 못했어요. 잠시 뒤에 다시 시도해 주세요.'

/** result·reason 쿼리 이름. 서버(GithubOAuthService.CallbackResult)와 같다. */
export const RESULT_QUERY_KEYS: string[] = ['result', 'reason']

const RESULT_BANNERS: Record<string, GithubBanner> = {
  connected: { tone: 'success', message: 'GitHub 계정을 연결했어요.' },
  denied: {
    tone: 'info',
    message: 'GitHub에서 연결을 거절했어요. 다시 연결하려면 "GitHub 연결"을 눌러 주세요.',
  },
}

const REASON_MESSAGES: Record<string, string> = {
  STATE_MISMATCH: '연결 요청이 만료됐거나 올바르지 않아요. 처음부터 다시 시도해 주세요.',
  EXCHANGE_FAILED: 'GitHub와 연결하지 못했어요. 잠시 뒤에 다시 시도해 주세요.',
  ACCOUNT_IN_USE:
    '이 GitHub 계정은 다른 회원에 연결되어 있어요. 전에 가입한 계정이 있다면 그 계정에서 연결을 해제한 뒤 다시 시도해 주세요.',
  ALREADY_CONNECTED:
    '이미 GitHub 계정이 연결돼 있어요. 다른 계정으로 바꾸려면 먼저 연결을 해제해 주세요.',
}

const first = (value: unknown): unknown => (Array.isArray(value) ? value[0] : value)

/**
 * 승인 뒤 서버가 보낸 `/github?result=…&reason=…` 쿼리를 안내 띠로 바꾼다. 모르는 result 는 null(띠를 보이지 않는다).
 * 모르는 reason 이거나 reason 이 없는 error 는 일반 문구를 쓴다. 쿼리 값은 문구에 그대로 쓰지 않는다(고정 목록의 문구만 나간다).
 */
/** 라우터 쿼리처럼 값이 글자나 글자 배열인 객체. */
export type QueryLike = Record<string, unknown>

export function resultBanner(query: QueryLike = {}): GithubBanner | null {
  const result = first(query.result)
  if (typeof result !== 'string') return null
  if (Object.hasOwn(RESULT_BANNERS, result)) return RESULT_BANNERS[result]
  if (result !== 'error') return null
  const reason = first(query.reason)
  return {
    tone: 'error',
    message:
      typeof reason === 'string' && Object.hasOwn(REASON_MESSAGES, reason)
        ? REASON_MESSAGES[reason]
        : GITHUB_GENERIC_ERROR,
  }
}

/** result·reason 만 지운 쿼리. 다른 쿼리는 그대로 둔다(새로고침해도 띠가 다시 뜨지 않게 주소에서 지운다). */
export function queryWithoutResult<V>(query: Record<string, V> = {}): Record<string, V> {
  return Object.fromEntries(
    Object.entries(query).filter(([key]) => !RESULT_QUERY_KEYS.includes(key)),
  )
}

/** 쿼리에 지울 result·reason 이 있는지. */
export function hasResultQuery(query: QueryLike = {}): boolean {
  return RESULT_QUERY_KEYS.some((key) => query[key] !== undefined)
}

/**
 * GET /github/connection 응답 정리. 서버는 연결이 없으면 login·connectedAt 키를 보내지 않는다.
 * configured 가 없으면(옛 서버) 준비된 것으로 보지 않고 false 로 둔다: 눌러서 503 을 받는 것보다 버튼을 막는 쪽이 안전하다.
 */
export function normalizeConnection(data: RawGithubConnection = {}): GithubConnection {
  const connected = data.connected === true
  return {
    configured: data.configured === true,
    connected,
    login: connected && typeof data.login === 'string' ? data.login : '',
    connectedAt: connected && typeof data.connectedAt === 'string' ? data.connectedAt : '',
  }
}

/** 연결 시각 "2026.12.05 12:33". 읽을 수 없으면 빈 문자열. */
export function connectedAtText(value: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value ?? '')
  return m ? `${m[1]}.${m[2]}.${m[3]} ${m[4]}:${m[5]}` : ''
}

/** 계정 이름 옆에 보일 프로필 주소. GitHub 로그인 이름 규칙에 맞을 때만 만든다(맞지 않으면 링크를 만들지 않는다). */
export function profileUrl(login: unknown): string {
  return typeof login === 'string' && /^[A-Za-z0-9](?:[A-Za-z0-9_-]{0,98}[A-Za-z0-9])?$/.test(login)
    ? `https://github.com/${login}`
    : ''
}

/** 오류 응답(toApiError 결과)을 화면 문구로. 서버 문구가 있으면 쓰고 없으면 일반 문구. */
export function githubConnectionErrorMessage(error: GithubError | null | undefined): string {
  switch (error?.code) {
    case 'GITHUB_NOT_CONFIGURED':
      return GITHUB_NOT_CONFIGURED_MESSAGE
    case 'GITHUB_ALREADY_CONNECTED':
      return REASON_MESSAGES.ALREADY_CONNECTED
    case 'NETWORK_ERROR':
      return '서버에 연결하지 못했어요. 잠시 뒤에 다시 시도해 주세요.'
    default:
      return error?.message || GITHUB_GENERIC_ERROR
  }
}

/**
 * POST /github/connection/start 가 준 주소로 어떻게 이동할지. 서버가 준 값이라도 https 주소와 같은 사이트 안 경로만 따른다
 * (`javascript:` 같은 것은 null). 같은 사이트 경로는 화면 전환(router)으로, 그 밖은 브라우저 이동(assign)이다.
 * mock 은 `/github?result=connected` 를 주므로 전체 새로고침 없이 이동해 메모리의 모의 연결이 사라지지 않는다.
 */
export function navigationTarget(url: unknown): GithubNavigationTarget | null {
  if (typeof url !== 'string' || url.trim() === '') return null
  const text = url.trim()
  if (text.startsWith('/') && !text.startsWith('//') && !text.includes('\\'))
    return { type: 'route', to: text }
  try {
    const parsed = new URL(text)
    return parsed.protocol === 'https:' ? { type: 'external', to: parsed.href } : null
  } catch {
    return null
  }
}
