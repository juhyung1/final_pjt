// 경험 기록·체크아웃·역량 태그 타입. 근거: ExperienceService.java(Request, Tag, Experience, Checkin),
// CheckinService.java(Request, Checkin), CompetencyResponse.java 와 API 명세 초안 v1.3 2.2절.

/** 경험 종류. ERD 초안 v1.3 experience.type 의 값 목록(ExperienceService.TYPES). */
export type ExperienceType =
  | 'CLASS'
  | 'ASSIGNMENT'
  | 'PROJECT'
  | 'SELF'
  | 'INTERN'
  | 'ACTIVITY'
  | 'CONTEST'
  | 'CERT'
  | 'PARTTIME'
  | 'OTHER'

/** 역량 태그 수준: 1 도움 받아 · 2 독립. 서버 검증은 @Min(1) @Max(2). */
export type CompetencyLevel = 1 | 2

/** 체크아웃 경위. ERD 초안 v1.3 checkin.reason 의 값 목록(CheckinService.REASONS). */
export type CheckinReason = 'VOLUNTEER' | 'ASSIGNED' | 'REQUIRED' | 'OTHER'

/** 체크아웃 점수(몰입도·다시 하고 싶은 정도). 서버 검증은 @Min(1) @Max(5). */
export type CheckinScore = 1 | 2 | 3 | 4 | 5

/** 경험에 붙은 역량 태그(화면에서 쓰는 모양). 서버 Experience.Tag 는 { competencyId, name, level } 이다. */
export interface CompetencyTag {
  competencyId: number
  name: string
  level: CompetencyLevel | null
}

/** 서버가 태그를 주는 모양. 명세에 이름 필드가 정해지지 않아 id·displayName·name 도 받아 준다. */
export interface RawCompetencyTag {
  competencyId?: number
  id?: number
  displayName?: string
  name?: string
  level?: CompetencyLevel | null
}

/** 체크아웃. 서버 CheckinService.Checkin(experienceId 는 목록 조회에서만 온다). */
export interface Checkin {
  id: number
  experienceId?: number
  jobRoleId: number | null
  reason: CheckinReason
  retryIntent: CheckinScore | null
  immersion: CheckinScore | null
  difficulty: string | null
  /** 체크아웃 날짜. 날짜 칸이 없어, 새 기록과 함께 남기면 경험 시작일이 들어가고 상세에서 나중에 더하면 남긴 날(한국 날짜)이 들어간다. */
  doneDate: string
  /** 체크아웃을 남긴 날(작성일, 한국 날짜 'YYYY-MM-DD'). 홈 주간 막대·챌린지 인증이 쓴다. 옛 응답에는 없을 수 있다. */
  createdDate?: string
}

/** 경험 기록. 서버 ExperienceService.Experience 에서 태그를 화면 모양으로 바꾼 것. 날짜는 'YYYY-MM-DD'. */
export interface Experience {
  id: number
  /** 시작일. 분석·체크아웃·챌린지는 이 날짜만 쓴다. */
  doneDate: string
  /** 종료일(선택). 없으면 하루짜리이거나 ongoing 이 true 인 진행 중이다. */
  endDate?: string | null
  ongoing?: boolean
  type: ExperienceType
  task: string
  /** 경험 제목. 제목이 없는 기존 기록은 한 일 첫 줄로 대신 보여 준다. utils/experienceTitle.ts */
  title?: string | null
  outputLink: string | null
  revision?: number
  createdAt?: string
  updatedAt?: string
  competencies: CompetencyTag[]
  checkins: Checkin[]
}

/** 지우기 전에 함께 사라질 챌린지 인증 수. 서버 ExperienceService.DeletionImpact·CheckinService.DeletionImpact. */
export interface DeletionImpact {
  /** 사라질 인증 건수 */
  challengeCertificationCount: number
  /** 그 인증이 걸린 챌린지 수(중복 없음) */
  challengeCount: number
}

/** 서버가 경험을 주는 모양(태그·체크아웃이 비어 올 수 있다). */
export type RawExperience = Omit<Experience, 'competencies' | 'checkins'> & {
  competencies?: RawCompetencyTag[]
  checkins?: Checkin[]
}

/** 작성·수정 요청의 태그 한 건. 서버 ExperienceService.TagInput. */
export interface CompetencyTagInput {
  competencyId: number
  level: CompetencyLevel | null
}

/** 작성(POST)·수정(PATCH) 요청 본문. 서버 ExperienceService.Request. */
export interface ExperiencePayload {
  doneDate: string
  /** 종료일(선택). 비우면 null. 진행 중이면 반드시 null. */
  endDate?: string | null
  ongoing?: boolean
  type: ExperienceType | ''
  /** 제목(선택). 빈 문자열은 저장된 제목을 지운다. */
  title?: string
  task: string
  outputLink: string | null
  competencies: CompetencyTagInput[]
}

/** 경험 목록 조회 조건. 빈 문자열·null 은 요청에서 뺀다. */
export interface ExperienceListParams {
  from?: string
  to?: string
  type?: string
  competencyId?: string | number
  jobRoleId?: string | number
  keyword?: string
  page?: number
  size?: number
  sort?: string
}

/** 직무별 역량 칩의 색(BaseChip tone). neutral 은 여러 직무에 속한 "공통"이다. */
export type RoleTone = 'primary' | 'mint' | 'notice' | 'purple' | 'neutral'

/** 역량 칩 하나의 색과 그 색이 뜻하는 직무 이름. */
export interface CompetencyMark {
  tone: RoleTone
  label: string
}

/** 경험 태그·필터용 역량 선택지. 서버 CompetencyResponse 에서 id 와 이름만 쓴다. */
export interface CompetencyOption {
  id: number
  name: string
}

/** 체크아웃 작성(POST)·수정(PATCH) 요청 본문. 서버 CheckinService.Request. */
export interface CheckinPayload {
  experienceId: number
  doneDate: string
  reason: CheckinReason
  jobRoleId: number | null
  immersion: CheckinScore | null
  retryIntent: CheckinScore | null
  difficulty: string | null
}

/** 직무 선택지(체크아웃의 관련 직무). 서버 JobRoleSummaryResponse 에서 id 와 이름만 쓴다. */
export interface JobRoleOption {
  id: number
  name: string
}

/** 역량 추천 한 건의 결정. 서버 SkillTagService.Item.decision 은 PENDING(아직 안 정함) · ACCEPTED · REJECTED 다. */
export type SkillTagDecision = 'PENDING' | 'ACCEPTED' | 'REJECTED'

/** GET /experiences/{id}/skill-tags 의 추천 한 건. 서버 SkillTagService.Item. */
export interface RawSkillTagItem {
  id: number
  competencyId: number
  competencyName: string
  suggestedLevel: CompetencyLevel
  reason: string
  rank: number
  decision: SkillTagDecision
  decidedAt: string | null
}

/** GET /experiences/{id}/skill-tags 응답. 서버 SkillTagService.Suggestions. stale 이면 추천을 받은 뒤 경험이 고쳐져 수락할 수 없다. */
export interface RawSkillTagSuggestions {
  experienceRevision: number
  jobId: number | null
  stale: boolean
  items: RawSkillTagItem[]
}
