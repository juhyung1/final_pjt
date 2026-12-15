// 탈퇴한 회원을 화면에 부르는 이름. 서버(WithdrawalService·PostDtos)는 닉네임을 "탈퇴한 사용자"로 보내므로
// 화면에서는 이 이름으로 바꿔 보인다(표시만 바꾸고 서버 값은 그대로 둔다).
export const WITHDRAWN_MEMBER_LABEL = '탈퇴한 회원'

const SERVER_WITHDRAWN_NICKNAME = '탈퇴한 사용자'

/** 서버가 준 닉네임이 탈퇴 표시면 "탈퇴한 회원"으로 바꾼다. 다른 닉네임은 그대로 둔다. */
export function displayNickname(nickname: string): string {
  return nickname === SERVER_WITHDRAWN_NICKNAME ? WITHDRAWN_MEMBER_LABEL : nickname
}
