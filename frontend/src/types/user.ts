// 회원·프로필 타입. 근거: UserController.java(Profile·Update·Roles·Withdrawal record, GET /users/me·/users/{id} 의 Map 응답), AuthController.UserResponse.

/** GET /users/me, PATCH /users/me, PUT /users/me/interest-roles 응답. 서버는 Map 으로 id·loginId·nickname·role·learningStage·jobRoleIds 를 준다. */
export interface UserAccount {
  id: number
  loginId: string
  nickname: string
  role: string
  learningStage: string | null
  jobRoleIds: number[]
  /** 비밀번호 회원(PASSWORD) 또는 구글 가입 회원(GOOGLE, 비밀번호 없음). 탈퇴 확인 방식을 고른다 */
  loginType?: 'PASSWORD' | 'GOOGLE'
}

/** GET /auth/google/pending: 처음 들어온 구글 계정의 이메일·이름(가입 화면 미리 채우기). */
export interface GooglePending {
  email: string
  name: string
}

/** POST /auth/google/signup 본문. */
export interface GoogleSignupForm {
  name: string
  nickname: string
  agreeTerms: boolean
  agreePrivacy: boolean
}

/** POST /auth/google/signup 응답: 가입한 회원과 돌아갈 화면(서버가 같은 사이트 경로만 남긴다). */
export interface GoogleSignupResult {
  user: { id: number; loginId: string; nickname: string; role: string }
  redirect: string
}

/** 마이페이지가 입력칸에 쓰는 계정 값. 학습 단계가 서버에서 null 이면 고치기 전까지 null 그대로 두고(보내도 서버가 바꾸지 않는다) 입력칸에는 빈 글자로 보인다. */
export interface AccountForm {
  loginId: string
  nickname: string
  learningStage: string | null
  jobRoleIds: number[]
}

/** 서버 UserController.Profile record. GET·PUT /users/me/profile 의 본문이자 응답이다(날짜는 yyyy-MM-dd). */
export interface UserProfile {
  weeklyMinutes: number | null
  exploreGoal: string | null
  projectName: string | null
  projectEndDate: string | null
  currentRole: string | null
}

/** 입력칸 값. 숫자 칸(weeklyMinutes)은 입력하면 숫자, 비우면 '' 이고, 보낼 때 숫자나 null 로 바꾼다. */
export interface ProfileForm {
  weeklyMinutes: string | number
  exploreGoal: string
  projectName: string
  projectEndDate: string
  currentRole: string
}

/** PUT /users/me/profile 본문. 서버 UserController.Profile 과 같다. 빈 칸은 null 이다. */
export interface ProfilePayload {
  weeklyMinutes: number | null
  exploreGoal: string
  projectName: string
  projectEndDate: string | null
  currentRole: string
}

/** 탐색 목표 선택지 한 칸. 값은 서버가 받는 BROAD·COMPARE·PREPARE. */
export interface ExploreGoal {
  value: string
  label: string
}

/** 불러온 탐색 목표를 선택칸에 넣을 값으로 바꾼 결과. legacy 는 선택지에 없어 비운 옛 값이다. */
export interface ExploreGoalField {
  value: string
  legacy: string | null
}

/** 가입 화면 입력값. 비밀번호 확인 칸은 화면에서만 비교하고 서버로 보내지 않는다(SignupPayload). */
export interface SignupForm {
  /** 가입할 이메일 주소. 로그인 아이디가 된다. */
  loginId: string
  password: string
  passwordConfirm: string
  name: string
  nickname: string
  /** [필수] 이용약관 동의 */
  agreeTerms: boolean
  /** [필수] 개인정보 수집·이용 동의 */
  agreePrivacy: boolean
}

/** POST /users 본문(서버 AuthController.Registration). */
export type SignupPayload = Omit<SignupForm, 'passwordConfirm'>

/** POST /auth/email/code·/auth/password/forgot 응답. 다시 보내기까지 기다릴 초. */
export interface MailSent {
  cooldownSeconds: number
}

/** POST /auth/nickname/check 응답. */
export interface NicknameAvailability {
  available: boolean
}

/** 비밀번호 변경 입력값. 확인 칸은 화면에서만 비교한다. */
export interface PasswordChangeForm {
  currentPassword: string
  newPassword: string
  passwordConfirm: string
}

/** PUT /users/me/interest-roles 본문(서버 Roles record). */
export interface InterestRolesPayload {
  jobRoleIds: number[]
}

/** PATCH /users/me 본문(서버 Update record). */
export interface AccountPayload {
  nickname: string
  learningStage: string | null
}

/** 공개 프로필의 공개 활동 한 건(post.id, post.title). */
export interface ProfileActivity {
  id: number
  title: string
  /** 게시판 종류(REVIEW·MENTOR_QA·FREE). 서버에 아직 없다(백엔드 필요), 있으면 칩으로 보인다. */
  category?: string
  /** 'YYYY-MM-DD' 작성일. 서버에 아직 없다(백엔드 필요). */
  createdAt?: string
  /** 댓글 수. 서버에 아직 없다(백엔드 필요). */
  commentCount?: number
}

/**
 * GET /users/{id} 응답(서버 Map). id·nickname·activities 는 이 화면이 쓰고,
 * me(내 프로필인지)·following(내가 팔로우 중인지)·followerCount·followingCount 는 W3-01 팔로우 버튼과 수에 쓴다.
 */
export interface PublicProfile {
  id: number
  nickname: string
  activities?: ProfileActivity[]
  me?: boolean
  following?: boolean
  followerCount?: number
  followingCount?: number
}
