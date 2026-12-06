// W3-01 팔로우 타입. 근거: 백엔드 FollowController(FollowStatus·FollowUser), UserController.publicProfile.

/** POST /users/{id}/follow(201) 응답. 팔로우한 뒤의 상태와 대상의 수. */
export interface FollowStatus {
  userId: number
  following: boolean
  followerCount: number
  followingCount: number
}

/** GET /users/{id}/followers·followings 의 한 사람. 탈퇴한 회원은 서버가 목록에서 뺀다. */
export interface FollowUser {
  id: number
  nickname: string
  followedAt: string | null
}

/** 팔로우 버튼이 보는 상태: 내가 팔로우 중인지, 대상의 팔로워 수. */
export interface FollowState {
  following: boolean
  followerCount: number
}

export type FollowListKind = 'followers' | 'followings'
