// 공고·스크랩·경험 공백 타입. 근거: PostingDtos.java(PostingItem·PostingDetail·RequirementItem), LivePostingItem.java·
// LivePostingResponse.java, SkillResponse.java, ScrapController.java(Create·Edit·Scrap), PostingGapResponse.java, API 명세 초안 v1.3 2.8절.
// 서버 모양(Raw*)과 화면 모양을 나눴다. 값 목록(경력·요구 종류)은 서버가 문자열로 주므로 모르는 값이 와도 화면이 깨지지 않게 string 으로 둔다.

/** 경력 조건. ERD 초안 v1.3 job_posting.career_condition 의 값 목록. */
export type CareerCondition = 'NEWCOMER' | 'EXPERIENCED' | 'ANY'

/** 요구 종류. ERD 초안 v1.3 posting_requirement.requirement_type 의 값 목록. */
export type RequirementType = 'REQUIRED' | 'PREFERRED' | 'UNSPECIFIED'

/** 정렬. API 명세 2.8절 sort 값. recommended 는 로그인한 회원만 쓴다. */
export type PostingSortValue = 'deadline' | 'latest' | 'recommended'

export interface PostingSortOption {
  value: PostingSortValue
  label: string
  memberOnly?: boolean
}

/** 서버 PostingDtos.RequirementItem. 빠진 값은 normalize 가 채운다. name 은 옛 mock 의 이름이다. */
export interface RawRequirement {
  id?: number
  skillId?: number | null
  skillName?: string | null
  competencyId?: number | null
  competencyName?: string | null
  name?: string
  requirementType?: string | null
  quote?: string | null
}

export interface Requirement {
  id: number
  name: string
  skillId: number | null
  competencyId: number | null
  skillName: string
  competencyName: string
  requirementType: string
  quote: string
}

/**
 * 서버 PostingDtos.PostingItem(목록)·PostingDetail(상세). 목록에는 matchRate 가, 상세에는 body 가 있다.
 * career 는 서버 record 에는 없고 옛 mock 이 쓰던 이름이다.
 */
export interface RawPosting {
  id: number
  title?: string | null
  company?: string | null
  jobRoleId?: number | null
  jobRoleName?: string | null
  careerCondition?: string | null
  career?: string | null
  sourceUrl?: string | null
  publishedAt?: string | null
  expiresAt?: string | null
  expired?: boolean | null
  body?: string | null
  /** 운영자가 만든 AI 3줄 요약(줄바꿈으로 이은 글). 상세에만 오고 없으면 null. */
  aiSummary?: string | null
  requirements?: RawRequirement[] | null
  matchRate?: number | null
  scrapped?: boolean | null
  scrapId?: number | null
}

export interface Posting {
  id: number
  title: string
  company: string
  jobRoleId: number | null
  jobRoleName: string
  careerCondition: string
  sourceUrl: string
  publishedAt: string | null
  expiresAt: string | null
  /** 서버가 정한 마감 여부(서울 기준). 값이 없을 때만 null 이고 그때는 날짜로 계산한다. */
  expired: boolean | null
  /** 공고 본문. 상세에만 온다. */
  body: string
  /** AI 3줄 요약(줄바꿈으로 이은 글). 아직 없으면 null. */
  aiSummary: string | null
  requirements: Requirement[]
  /** 추천순에서만 온다(0~1). 요구 역량이 없는 공고는 null. */
  matchRate: number | null
  /** 로그인한 회원이 관심 공고로 저장한 공고인지(목록·상세). 비회원은 늘 false. */
  scrapped: boolean
  /** 저장한 관심 공고의 id(DELETE /scraps/{id} 로 취소). 저장 안 했으면 null. */
  scrapId: number | null
}

/** GET /postings 쿼리. 빈 문자열·undefined 는 보내지 않는다. 주소 쿼리에서 읽은 문자열을 그대로 받는다. */
export interface PostingListParams {
  jobRoleId?: string
  keyword?: string
  /** 고른 기술 id. 여러 개는 skillId 를 반복해 보낸다(서버는 모두 요구하는 공고만, 최대 10개). */
  skillId?: string[]
  competencyId?: string
  /** 여러 개는 반복해 보낸다(?requirementType=REQUIRED&requirementType=PREFERRED). */
  requirementType?: string[]
  career?: string
  gapOnly?: boolean
  includeExpired?: boolean
  /** true 면 마감일이 없는 상시 채용 공고만. 보내지 않으면 거르지 않는다. */
  alwaysOpen?: boolean
  sort?: string
  page?: number
  size?: number
}

/** 서버 LivePostingItem. scrapped 는 지금 보는 회원이 저장했는지다. */
export interface RawLivePosting {
  id: number
  title?: string | null
  institution?: string | null
  hireTypes?: string[] | null
  recruitType?: string | null
  regions?: string[] | null
  startDate?: string | null
  endDate?: string | null
  sourceUrl?: string | null
  scrapped?: boolean | null
  scrapId?: number | null
}

export interface LivePosting {
  id: number
  title: string
  institution: string
  hireTypes: string[]
  recruitType: string
  regions: string[]
  startDate: string | null
  endDate: string | null
  sourceUrl: string
  scrapped: boolean
  /** 저장한 관심 공고의 id(DELETE /live-scraps/{id} 로 취소). 저장 안 했으면 null. */
  scrapId: number | null
}

/** 실시간 목록 정렬. 마감 임박(기본)과 공고 시작일이 늦은 순(최신). */
export type LiveSort = 'deadline' | 'latest'

/** 서버 LivePostingDetail. 긴 글은 외부에서 받은 글자 그대로라 HTML 로 넣지 않는다. */
export interface RawLivePostingDetail extends RawLivePosting {
  qualification?: string | null
  preference?: string | null
  preferenceCondition?: string | null
  process?: string | null
  disqualification?: string | null
  education?: string | null
  headcount?: number | null
  fields?: string[] | null
  substitute?: boolean | null
  /** 지금 목록에 없어 저장할 때 복사한 내용을 준 것이면 true. */
  fromSavedCopy?: boolean | null
  fetchedAt?: string | null
  stale?: boolean | null
}

export interface LivePostingDetail extends LivePosting {
  qualification: string
  preference: string
  preferenceCondition: string
  process: string
  disqualification: string
  education: string
  headcount: number | null
  fields: string[]
  substitute: boolean
  fromSavedCopy: boolean
  fetchedAt: string | null
  stale: boolean
}

/** 서버 LivePostingResponse. stale 이 true 면 외부 호출이 실패해서 마지막 성공 데이터를 준 것이다. */
export interface RawLivePostingResponse {
  content?: RawLivePosting[] | null
  fetchedAt?: string | null
  stale?: boolean
}

export interface LivePostingList {
  content: LivePosting[]
  fetchedAt: string | null
  stale: boolean
}

/** 서버 SkillResponse. 배열로 오거나 페이지 응답({ content })으로 올 수 있다. */
export interface RawSkill {
  id: number
  name?: string | null
  competencyId?: number | null
  competencyName?: string | null
}

export interface Skill {
  id: number
  name: string
  competencyId: number | null
  competencyName: string
}

/**
 * 서버 ScrapController.Scrap(등록 공고) 또는 SavedScrap(GET /saved-postings·/live-scraps).
 * 서버는 예전에 적은 저장 이유(reason)·메모(note)도 주지만 화면에서 쓰지 않는다(12/22).
 * postingId(등록 공고)와 livePostingId(실시간 공공기관 공고) 중 하나만 값이 있다. id 는 표마다 따로라 두 종류가 겹칠 수 있다.
 */
export interface RawScrap {
  id: number
  postingId?: number | null
  livePostingId?: number | null
  title?: string | null
  company?: string | null
  expiresAt?: string | null
  expired?: boolean | null
  savedAt?: string | null
  /** POST /scraps 응답에만 온다. 마감일을 내 일정(DEADLINE)에 새로 넣었으면 true. */
  scheduleAdded?: boolean | null
}

export interface Scrap {
  id: number
  postingId: number | null
  livePostingId: number | null
  title: string
  company: string
  expiresAt: string | null
  expired: boolean | null
  savedAt: string | null
  /** 저장 응답에서만 의미가 있다(목록·수정은 false). 마감일 일정을 새로 넣었는지. */
  scheduleAdded: boolean
}

/** 서버 PostingGapResponse.CompetencyItem. */
export interface RawGapItem {
  competencyId: number
  competencyName?: string | null
  name?: string | null
  postingCount?: number | null
  requiredPostingCount?: number | null
  ratio?: number | null
  experienceIds?: number[] | null
}

export interface GapItem {
  competencyId: number
  name: string
  postingCount: number
  requiredPostingCount: number
  /** 퍼센트 숫자(예: 66.7). 값이 없으면 null 이라 화면에서 비율을 숨긴다. */
  ratio: number | null
  /** evidenced 에서는 최근 경험이 먼저다. gaps 에서는 빈 배열이다. */
  experienceIds: number[]
}

/** 서버 RequirementStatsResponse: 직무 공고가 요구하는 역량의 비율(공개). */
export interface RawRequirementStats {
  jobRoleId: number
  jobRoleName?: string | null
  postingCount?: number | null
  items?:
    | {
        competencyId: number
        competencyName?: string | null
        postingCount?: number | null
        ratio?: number | null
      }[]
    | null
}

export interface RequirementStat {
  competencyId: number
  name: string
  postingCount: number
  /** 퍼센트 숫자(예: 66.7) */
  ratio: number
}

export interface RequirementStats {
  jobRoleId: number
  jobRoleName: string
  /** 요구 역량이 확정된 공고 수(마감 포함) */
  postingCount: number
  items: RequirementStat[]
}

/** 서버 PostingGapResponse. */
export interface RawGap {
  jobRoleId: number
  jobRoleName?: string | null
  postingCount?: number | null
  hasExperience?: boolean
  gaps?: RawGapItem[] | null
  evidenced?: RawGapItem[] | null
}

export interface Gap {
  jobRoleId: number
  jobRoleName: string
  /** 확정된 요구 역량이 1개 이상인 직무 공고 수(마감 포함). 등록 공고 수보다 작을 수 있다. */
  postingCount: number
  hasExperience: boolean
  gaps: GapItem[]
  evidenced: GapItem[]
}

/** 요구 역량 묶음(S-20 본문). */
export interface RequirementGroups {
  required: Requirement[]
  preferred: Requirement[]
  unspecified: Requirement[]
}

// ---- AI 공고 도우미(POSTING_HELPER, posting-helper-v1) ----

/** AI 결과에 든 근거 한 건(요구 또는 경험). 이름은 서버가 입력에서 채운 값이다. */
export interface RawHelperRef {
  id?: number | null
  name?: string | null
}

export interface RawHelperGap {
  competencyId: number
  competencyName?: string | null
  requirementType?: string | null
  sentence?: string | null
}

export interface RawHelperQuestion {
  question?: string | null
  requirements?: RawHelperRef[] | null
  experiences?: RawHelperRef[] | null
  answerHint?: string | null
}

export interface RawPostingHelper {
  postingId?: number | null
  summary?: string | null
  hasExperience?: boolean
  gaps?: RawHelperGap[] | null
  questions?: RawHelperQuestion[] | null
}

/** 근거 한 건(화면 모양). */
export interface HelperRef {
  id: number
  name: string
}

export interface HelperGap {
  competencyId: number
  competencyName: string
  requirementType: string
  sentence: string
}

export interface HelperQuestion {
  question: string
  requirements: HelperRef[]
  experiences: HelperRef[]
  answerHint: string
}

export interface PostingHelper {
  summary: string
  hasExperience: boolean
  gaps: HelperGap[]
  questions: HelperQuestion[]
}
