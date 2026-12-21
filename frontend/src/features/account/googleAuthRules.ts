// 구글 로그인 결과 쿼리 → 화면 안내(반응형 없음). 서버(GoogleLoginService)가 고정 목록의 값만 붙여 보낸다.
// 로그인 화면: ?oauth=denied | ?oauth=error&reason=… , 마이페이지: ?reauth=google | denied | error&reason=…

export interface GoogleNotice {
  tone: 'info' | 'error' | 'success'
  message: string
}

const REASONS: Record<string, string> = {
  NOT_CONFIGURED: '구글 로그인은 아직 준비 중이에요. 아이디로 로그인해 주세요.',
  STATE_MISMATCH: '로그인 요청이 만료됐거나 올바르지 않아요. 처음부터 다시 시도해 주세요.',
  EXCHANGE_FAILED: '구글에서 계정 정보를 받지 못했어요. 잠시 뒤 다시 시도해 주세요.',
  ACCOUNT_MISMATCH: '가입할 때 쓴 구글 계정으로 확인해 주세요.',
  NOT_LINKED: '구글로 가입한 계정이 아니에요.',
}
const UNKNOWN = '구글 로그인 중 문제가 생겼어요. 다시 시도해 주세요.'

const first = (value: unknown): string =>
  typeof value === 'string'
    ? value
    : Array.isArray(value) && typeof value[0] === 'string'
      ? value[0]
      : ''

/** 로그인 화면 안내. 해당 쿼리가 없으면 null. */
export function loginNotice(query: Record<string, unknown>): GoogleNotice | null {
  const result = first(query.oauth)
  if (result === 'denied') return { tone: 'info', message: '구글 로그인을 취소했어요.' }
  if (result === 'error') return { tone: 'error', message: REASONS[first(query.reason)] ?? UNKNOWN }
  return null
}

/** 마이페이지 탈퇴 재인증 안내. reauthed 는 방금 구글로 확인을 마쳤는지(탈퇴 버튼을 켠다). */
export function reauthNotice(query: Record<string, unknown>): {
  notice: GoogleNotice | null
  reauthed: boolean
} {
  const result = first(query.reauth)
  if (result === 'google')
    return {
      notice: { tone: 'success', message: '구글 계정을 확인했어요. 5분 안에 탈퇴를 마쳐 주세요.' },
      reauthed: true,
    }
  if (result === 'denied')
    return { notice: { tone: 'info', message: '구글 확인을 취소했어요.' }, reauthed: false }
  if (result === 'error')
    return {
      notice: { tone: 'error', message: REASONS[first(query.reason)] ?? UNKNOWN },
      reauthed: false,
    }
  return { notice: null, reauthed: false }
}

/** 처리한 결과 쿼리를 뺀 쿼리(새로 고침해도 안내가 다시 뜨지 않게 주소에서 지운다). */
export function withoutGoogleQuery(query: Record<string, unknown>): Record<string, unknown> {
  const { oauth: _oauth, reauth: _reauth, reason: _reason, ...rest } = query
  return rest
}
