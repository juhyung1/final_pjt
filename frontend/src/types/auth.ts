/** 로그인한 사용자. 서버 AuthController.MeResponse(id, loginId, nickname, role, onboardingSeen) 와 같다. */
export interface AuthUser {
  id: number
  loginId: string
  nickname: string
  role: 'USER' | 'MENTOR' | 'ADMIN'
  /** 첫 둘러보기(온보딩)를 봤는지. 계정에 저장된다(users.onboarding_seen_at). 서버가 안 주면(옛 서버) undefined 라서 "모름"으로 보고 자동으로 열지 않는다. */
  onboardingSeen?: boolean
}
