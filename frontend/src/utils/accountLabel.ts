/** 구글로 가입한 회원의 아이디는 서버가 만든 무작위 값("google_…")이라 보여도 뜻이 없다. 대신 "구글 계정"으로 적는다. */
export const accountLabel = (loginId: string): string =>
  loginId.startsWith('google_') ? '구글 계정' : loginId
