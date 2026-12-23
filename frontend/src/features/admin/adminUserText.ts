// A-04 회원 권한 화면의 문구 규칙. 화면 상태 없이 글자만 다루는 순수 함수다.

export const ROLE_LABELS: Record<string, string> = {
  USER: '회원',
  MENTOR: '멘토',
  ADMIN: '운영자',
}

export const roleLabel = (role: string): string => ROLE_LABELS[role] ?? role

/** 받침이 없거나 ㄹ 받침이면 '로', 아니면 '으로' (멘토로, 회원으로). 한글이 아니면 '(으)로'. */
export function withRo(word: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00
  if (code < 0 || code > 11171) return `${word}(으)로`
  const jong = code % 28
  return `${word}${jong === 0 || jong === 8 ? '로' : '으로'}`
}

/** 구글로 가입한 회원의 아이디는 서버가 만든 무작위 값("google_…")이라 보여도 뜻이 없다. 대신 "구글 계정"으로 적는다. */
export const accountLabel = (loginId: string): string =>
  loginId.startsWith('google_') ? '구글 계정' : loginId

/** "2026-12-01T09:00:00" → "2026-12-01". 값이 없으면 '-'. */
export function joinedAt(value: string | null | undefined): string {
  return value ? String(value).slice(0, 10) : '-'
}
