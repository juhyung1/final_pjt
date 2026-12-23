// 운영자 화면(A-01 공고 관리·A-04 회원 권한) 타입. 근거: AdminPostingController(Item·Page)·AdminPostingService(Posting 입력 칸),
// AdminUserDtos.java(UserItem·RoleRequest), API 명세 v1.3. 챌린지·요구 검수 타입은 types/challenge.ts·types/requirement.ts.

/** 공고 구분. TUNE(조정용)·EVAL(평가용)·NONE(미지정). */
export type EvalSplit = 'TUNE' | 'EVAL' | 'NONE'

/** 서버 AdminPostingController.Item(목록 한 줄). extractStatus 는 최근 AI 추출 상태로 없으면 null 이다. */
export interface AdminPostingItem {
  id: number
  title: string
  company: string
  jobRoleId: number
  jobRoleName: string
  expiresAt: string | null
  evalSplit: string | null
  extractStatus: string | null
}

/** 서버 AdminPostingController.Page. */
export interface AdminPostingPage {
  content: AdminPostingItem[]
  page: number
  size: number
  totalElements: number
}

/** 마감 상태 필터. OPEN 진행 중(마감일이 오늘 이후), CLOSED 마감(마감일이 지남), ALWAYS 상시 채용(마감일 없음). */
export type AdminPostingDeadlineStatus = 'OPEN' | 'CLOSED' | 'ALWAYS'

/** 추출 상태 필터(가장 최근 AI 추출). NONE 은 추출 전(평가용 제외), RUNNING 은 대기 포함. */
export type AdminPostingExtractStatus = 'NONE' | 'RUNNING' | 'FAILED' | 'SUCCEEDED'

/** 공고 목록 검색·필터(주소의 keyword·jobRoleId·deadlineStatus·extractStatus). 비어 있으면 조건 없음. */
export interface AdminPostingFilters {
  keyword: string
  jobRoleId: number | null
  deadlineStatus: AdminPostingDeadlineStatus | ''
  extractStatus: AdminPostingExtractStatus | ''
}

/** 서버 AdminPostingService.Posting(상세). 날짜는 'YYYY-MM-DD'. */
export interface AdminPosting {
  id: number
  title: string
  company: string
  jobRoleId: number
  jobRoleName: string
  careerCondition: string
  sourceUrl: string | null
  body: string | null
  publishedAt: string | null
  expiresAt: string | null
  evalSplit: string | null
}

/** 공고 등록·수정 입력칸 값. 선택칸·날짜 입력이라 비어 있으면 빈 문자열, 직무는 고르기 전 빈 문자열이다. */
export interface AdminPostingForm {
  title: string
  company: string
  jobRoleId: number | string
  careerCondition: string
  sourceUrl: string
  body: string
  publishedAt: string
  expiresAt: string
  /** 상시 채용(마감일 없음). 체크하면 마감일 칸이 비고 서버에는 expiresAt null + alwaysOpen true 로 보낸다. */
  alwaysOpen: boolean
  evalSplit: string
}

/** POST·PATCH /admin/postings 본문. 빈 입력은 null 로 보낸다(서버가 검증한다). 상시 채용이면 alwaysOpen true·expiresAt null. */
export interface AdminPostingPayload {
  title: string | null
  company: string | null
  jobRoleId: number
  careerCondition: string | null
  sourceUrl: string | null
  body: string | null
  publishedAt: string | null
  expiresAt: string | null
  alwaysOpen: boolean
  evalSplit: string | null
}

/** 서버 AdminUserDtos.UserItem. role 은 USER·MENTOR·ADMIN. */
export interface AdminUser {
  id: number
  loginId: string
  nickname: string
  role: string
  createdAt: string | null
}

/** 서버 PageResponse<UserItem>. */
export interface AdminUserPage {
  content: AdminUser[]
  page: number
  size: number
  totalElements: number
}

/** 바꿀 수 있는 역할. ADMIN 회원은 409 ADMIN_ROLE_LOCKED. */
export type AssignableRole = 'USER' | 'MENTOR'

export interface AdminUserListParams {
  keyword?: string
  page?: number
  size?: number
}

/** 서버 AdminDashboardDtos.AiToday. 입력·출력 토큰은 따로 저장하지 않아 합계만 있다. avgLatencyMs 는 호출이 없으면 null. errorRate 는 0~1. */
export interface AdminDashboardAiToday {
  calls: number
  totalTokens: number
  errors: number
  errorRate: number
  avgLatencyMs: number | null
}

/** 서버 AdminDashboardDtos.DailyCalls. date 는 YYYY-MM-DD(서울 기준). */
export interface AdminDashboardDay {
  date: string
  calls: number
}

/** 서버 AdminDashboardDtos.Todo. 운영자가 처리할 일의 건수. failedExtracts·waitingExtracts 는 공고 목록 extractStatus=FAILED·NONE 의 건수와 같다. */
export interface AdminDashboardTodo {
  pendingReviews: number
  failedExtracts: number
  waitingExtracts: number
  missingSummaries: number
}

/** GET /admin/dashboard 응답(AdminDashboardDtos.Dashboard). 숫자 집계만 있다. */
export interface AdminDashboard {
  date: string
  totalUsers: number
  newUsersToday: number
  activeUsersToday: number
  aiToday: AdminDashboardAiToday
  dailyCalls: AdminDashboardDay[]
  todo: AdminDashboardTodo
}

/** 서버 AssistantSettingService.Status. enabled 는 운영자 스위치, keyConfigured 는 AI 키 설정 여부, active 는 지금 회원에게 열려 있는지다. */
export interface AssistantSwitch {
  enabled: boolean
  keyConfigured: boolean
  active: boolean
}

/** POST /admin/postings/summaries/generate 응답. requested 는 이번에 고른 공고 수, generated 는 만든 수, failed 는 건너뛴 수. */
export interface AdminSummaryResult {
  requested: number
  generated: number
  failed: number
}
