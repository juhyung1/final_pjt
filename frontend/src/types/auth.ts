/** 로그인한 사용자. 서버 AuthController.UserResponse(id, loginId, nickname, role) 와 같다. */
export interface AuthUser {
  id: number
  loginId: string
  nickname: string
  role: 'USER' | 'MENTOR' | 'ADMIN'
}
