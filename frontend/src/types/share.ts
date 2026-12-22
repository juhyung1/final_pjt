// 멘토 읽기 전용 공유(JL15) 타입. 근거: ShareDtos.java(ShareRequest·RenewRequest·CreatedShare·ShareListResponse·ShareItem·SharedAnalysisResponse), API 명세 v1.3 2.14절.
import type { FieldError } from './api'
import type { AnalysisScore, AnalysisStatus } from './analysis'
import type { CompetencyLevel, CompetencyTag, ExperienceType } from './experience'

/** 공유 한 건의 상태. 서버 ShareDtos.STATUS_*. */
export type ShareStatus = 'OPEN' | 'EXPIRED' | 'REVOKED'

/** 상태 배지 색. */
export type ShareTone = 'primary' | 'neutral'

export interface ShareStatusInfo {
  label: string
  tone: ShareTone
}

/** 서버 ShareDtos.ShareJobRole. */
export interface RawShareJobRole {
  id?: number | null
  name?: string | null
}

/** 서버 ShareDtos.ShareItem. 토큰·분석 id 는 오지 않는다. 시각은 서울 기준 LocalDateTime(yyyy-MM-ddTHH:mm:ss). */
export interface RawShareItem {
  id: number
  jobRole?: RawShareJobRole | null
  status?: string | null
  expiresAt?: string | null
  createdAt?: string | null
  lastViewedAt?: string | null
  viewCount?: number | null
  includeExperiences?: boolean | null
  showNickname?: boolean | null
  /** 복사할 수 있는 열린 링크인지. 예전 링크·키 없음·회수·만료는 false. */
  copyable?: boolean | null
  /** "/shared/••••••••끝4글자". 복사할 수 없으면 없다. */
  maskedLink?: string | null
}

/** 화면 모양. */
export interface ShareItem {
  id: number
  jobRole: { id: number | null; name: string }
  status: string
  expiresAt: string | null
  createdAt: string | null
  lastViewedAt: string | null
  viewCount: number
  includeExperiences: boolean
  showNickname: boolean
  copyable: boolean
  maskedLink: string | null
}

/** 서버 ShareDtos.ExtendedShare. 같은 링크의 새 만료. */
export interface ExtendedShare {
  id: number
  status: string
  expiresAt: string | null
}

/** 서버 ShareDtos.ShareUrl. 화면에 보이지 않고 클립보드로만 간다. */
export interface ShareUrlResult {
  id: number
  sharePath: string
}

/** 서버 ShareDtos.ShareListResponse. openCount 는 쪽과 상관없는 열려 있는 공유 전체 수다. */
export interface RawShareList {
  content?: RawShareItem[] | null
  page?: number
  size?: number
  totalElements?: number
  openCount?: number | null
}

export interface ShareList {
  content: ShareItem[]
  page?: number
  size?: number
  totalElements?: number
  /** 숫자가 아니면 null(모름). */
  openCount: number | null
}

/** GET /shares 쪽 요청. */
export interface ShareListParams {
  page: number
  size: number
}

/** 서버 ShareDtos.CreatedShare. token 은 이 응답에서만 볼 수 있다. */
export interface CreatedShare {
  id: number
  token: string
  sharePath: string
  expiresAt: string | null
}

/** 링크 만들기에 넘기는 선택. 불리언은 비우면 false, 만료는 비우면 7일이다. */
export interface ShareOptions {
  analysisId: number | string
  jobRoleId: number | string
  includeExperiences?: boolean
  showNickname?: boolean
  expiresInDays?: number | string
}

/** POST /shares 본문. 서버 ShareDtos.ShareRequest. */
export interface ShareRequestBody {
  analysisId: number
  jobRoleId: number
  includeExperiences: boolean
  showNickname: boolean
  expiresInDays: number
}

/** 방금 만든 링크(화면 상태에만 둔다). */
export interface ShareLink {
  url: string
  expiresAt: string | null
}

/** 서버 ShareDtos.SharedCompetency. */
export interface RawSharedCompetency {
  name?: string | null
  level?: CompetencyLevel | null
}

/** 서버 ShareDtos.SharedExperience. */
export interface RawSharedExperience {
  doneDate?: string | null
  type?: ExperienceType | null
  task?: string | null
  competencies?: RawSharedCompetency[] | null
}

/** 서버 ShareDtos.SharedAnalysisResponse. experiences 는 주인이 켠 경우에만 오고, 아니면 키 자체가 없다. */
export interface RawSharedAnalysis {
  jobRoleName?: string | null
  periodStart?: string | null
  periodEnd?: string | null
  status?: string | null
  experienceScore?: number | null
  preferenceScore?: number | null
  quadrant?: string | null
  holdReason?: string | null
  evidenceCount?: number | null
  sharedBy?: string | null
  expiresAt?: string | null
  experiences?: RawSharedExperience[]
}

/** 멘토 화면의 근거 경험 한 건. key 는 목록 순서다(경험 id 는 오지 않는다). */
export interface SharedExperience {
  key: number
  doneDate: string
  type: ExperienceType | ''
  task: string
  competencies: CompetencyTag[]
}

/** 멘토 화면 모양. */
export interface SharedAnalysis {
  jobRoleName: string
  periodStart: string
  periodEnd: string
  status: string
  experienceScore: number | null
  preferenceScore: number | null
  quadrant: string | null
  holdReason: string | null
  evidenceCount: number
  sharedBy: string
  expiresAt: string | null
  experiences: SharedExperience[] | null
}

/** 멘토 화면이 오류를 어떻게 보일지. */
export interface SharedErrorView {
  kind: 'notfound' | 'expired' | 'unavailable' | 'error'
  message: string
  retry: boolean
}

/** 화면이 오류로 받는 값. ApiError 가 이 모양을 만족한다(테스트는 { status, code, message } 만 던진다). */
export interface ShareError {
  status?: number
  code?: string
  message?: string
  fieldErrors?: FieldError[]
  requestId?: string | null
}

/** 공유 가능 여부를 판단할 때 쓰는 분석의 부분. */
export interface ShareableAnalysis {
  status?: AnalysisStatus | string
  scores?: AnalysisScore[]
}

/** 선택지 문구를 만들 때 쓰는 직무 점수의 부분. */
export type ShareRoleScore = Pick<AnalysisScore, 'jobRoleName' | 'holdReason'>

/** 목록 쪽 합치기 상태. nextPage 는 다음에 요청할 쪽 번호다. */
export interface SharePaging {
  items: ShareItem[]
  nextPage: number
  total: number
  openCount: number | null
}

/** S-10 공유 만들기 모달의 세션 상태. */
export interface ShareCreateState {
  session: number
  creating: boolean
  created: ShareLink | null
  error: string
}

/** S-31 공유 목록의 상태. */
export interface ShareListState {
  seq: number
  loading: boolean
  loadError: ShareError | null
  paging: SharePaging
  moreLoading: boolean
  moreError: ShareError | null
  /** 목록을 둔 채 새로 받다가 실패한 이유 */
  refreshError: ShareError | null
}

/** 공유 목록 한 줄에서 할 수 있는 일. */
export interface ShareActions {
  canRevoke: boolean
  canRenew: boolean
  /** 열려 있고 복사할 수 있는 링크 */
  canCopy: boolean
  /** 회수되지 않은 링크(만료돼도 같은 주소로 다시 열 수 있다) */
  canExtend: boolean
  /** 열려 있지만 복사할 수 없는 예전 링크: "복사하려면 재발급" 안내 */
  needsReissue: boolean
}
