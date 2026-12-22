// 챌린지(F1312·F1313, JL13) 타입. 근거: ChallengeDtos.java(ChallengeSummary·ChallengeDetail·Participation·Progress·Certification·CertificationRequest), API 명세 v1.3 2.11절.

/** 기간 상태. 서버가 오늘(Asia/Seoul) 기준으로 계산해 준다. UPCOMING(시작 전)·ONGOING(진행 중)·ENDED(끝남). */
export type ChallengePeriod = 'UPCOMING' | 'ONGOING' | 'ENDED'

/** 인증할 수 있는 활동 종류. 서버 CertificationRequest.activityType 의 값이다. */
export type ActivityType = 'CHECKIN' | 'EXPERIMENT'

/** 서버 ChallengeDtos.ChallengeSummary(목록 카드). joined·achieved 는 로그인한 회원 기준이다. */
export interface RawChallengeSummary {
  id: number
  title?: string | null
  jobRoleId?: number | null
  jobRoleName?: string | null
  imageUrl?: string | null
  startDate?: string | null
  endDate?: string | null
  targetCount?: number | null
  period?: string | null
  joined?: boolean
  achieved?: number | null
}

/** 서버 ChallengeDtos.Certification(인증 한 건). label·activityDate 는 화면에 보일 활동 요약이다. */
export interface RawCertification {
  id: number
  activityType: string
  activityId: number
  label?: string | null
  activityDate?: string | null
  createdAt?: string | null
}

/** 서버 ChallengeDtos.Progress(달성도). rate 는 0~100(목표를 넘겨도 100). */
export interface RawProgress {
  achieved?: number | null
  targetCount?: number | null
  rate?: number | null
}

/** 서버 ChallengeDtos.Participation. 참여 중일 때만 상세에 들어 있다. */
export interface RawParticipation {
  joinedAt?: string | null
  progress?: RawProgress | null
  certifications?: RawCertification[] | null
}

/** 서버 ChallengeDtos.ChallengeDetail(상세). */
export interface RawChallengeDetail extends RawChallengeSummary {
  description?: string | null
  participation?: RawParticipation | null
}

export interface ChallengeSummary {
  id: number
  title: string
  jobRoleId: number | null
  jobRoleName: string
  imageUrl: string | null
  startDate: string
  endDate: string
  targetCount: number
  period: string
  joined: boolean
  achieved: number
}

export interface Certification {
  id: number
  activityType: string
  activityId: number
  label: string
  activityDate: string
  createdAt: string | null
}

export interface Progress {
  achieved: number
  targetCount: number
  rate: number
}

export interface Participation {
  joinedAt: string | null
  progress: Progress
  certifications: Certification[]
}

export interface ChallengeDetail {
  id: number
  title: string
  description: string
  jobRoleId: number | null
  jobRoleName: string
  imageUrl: string | null
  startDate: string
  endDate: string
  targetCount: number
  period: string
  participation: Participation | null
}

/** 운영자 챌린지 만들기(POST /challenges, multipart)의 입력값. 숫자 칸은 입력칸 값이라 문자열일 수 있다. */
export interface ChallengeForm {
  title: string
  description: string
  jobRoleId: number | string
  startDate: string
  endDate: string
  targetCount: number | string
  image?: File | null
}

/** 챌린지 이미지를 넣는 방법: 직접 올리기 | AI로 만들기 */
export type ImageMode = 'upload' | 'ai'

/** 운영자 AI 이미지 만들기(POST /challenges/image-drafts)의 요청 값. 응답은 이미지 바이트다. */
export interface ImageDraftRequest {
  title: string
  description: string
  jobRoleId: number
}

/** 인증할 활동 후보 한 건. date 는 체크아웃 날짜 또는 회고 저장일이다. */
export interface ActivityCandidate {
  id: number
  date: string
  label: string
}

/** 변경 요청 이름. challengeErrorMessage 가 같은 코드라도 동작에 따라 문구를 달리 고르는 열쇠다. */
export type ChallengeAction = 'join' | 'leave' | 'certify' | 'uncertify' | 'open'

// --- 기록 현황(JL13). 규칙은 api/challengeStreak.ts ---

/** 기록 계산에 쓰는 인증 한 건(날짜만 쓴다). */
export interface StreakCertification {
  activityDate?: string | null
}

export interface SummarizeInput {
  certifications: StreakCertification[] | null | undefined
  startDate: string
  endDate: string
  /** 'UPCOMING' | 'ONGOING' | 'ENDED' (서버 값) */
  period: string
  /** 오늘 'YYYY-MM-DD'(Asia/Seoul) */
  today: string
  /** 서버 달성 수(인증 건수) */
  achieved: number
  targetCount: number
}

export interface StreakBadge {
  key: string
  label: string
  earned: boolean
  hint: string
}

export interface StreakSummary {
  recordedDays: number
  longestStreak: number
  currentStreak: number | null
  futureCount: number
  badges: StreakBadge[]
  /** 일 번호 → 그날 인증 건수 */
  recordedCounts: Map<number, number>
  futureCounts: Map<number, number>
}

export interface CalendarInput {
  startDate: string
  endDate: string
  today: string
  recordedCounts?: Map<number, number>
  futureCounts?: Map<number, number>
}

/** 달력 한 칸. 기간 밖 칸은 null 로 둔다. */
export interface CalendarDay {
  date: string
  day: number
  recorded: number
  future: number
  isToday: boolean
  isFuture: boolean
}

export type CalendarWeek = (CalendarDay | null)[]

export interface WeekRange {
  from: number
  to: number
  collapsible: boolean
}

/** GET /checkins/{id} 응답 중 챌린지 화면이 쓰는 칸: 인증 내역의 체크아웃에서 경험 기록(S-08)으로 가려고 experienceId 를 읽는다. */
export interface CheckinRef {
  id: number
  experienceId: number
}
