// 직무·역량 사전(JL02) 타입. 근거: JobRoleSummaryResponse.java(목록)·JobRoleDetailResponse.java(상세)·BaselineResponse.java, API 명세 초안 v1.3 2.4절.

/** 직무 핵심 역량. 목록은 이름 문자열로, 상세는 { id, displayName, … } 로 준다. */
export interface RawJobRoleCompetency {
  id?: number
  competencyId?: number
  displayName?: string
  name?: string
}

export interface RawCareerNet {
  jobName?: string | null
  summary?: string | null
  syncedAt?: string | null
}

export interface RawJobRoleSource {
  name?: string | null
  baseDate?: string | null
}

/**
 * 서버 JobRoleSummaryResponse(목록: coreCompetencies 문자열 배열)와 JobRoleDetailResponse(상세: competencies 객체 배열).
 * summary·careernet 은 서버 record 에는 없고 mock 이 쓰는 이름이라 둘 다 받는다.
 */
export interface RawJobRole {
  id: number
  name?: string | null
  summary?: string | null
  description?: string | null
  baselineType?: string | null
  coreCompetencies?: (string | RawJobRoleCompetency)[] | null
  competencies?: (string | RawJobRoleCompetency)[] | null
  exampleTasks?: string[] | null
  careerNet?: RawCareerNet | null
  careernet?: RawCareerNet | null
  sources?: RawJobRoleSource[] | null
}

/** 문자열로 온 역량은 이름이 곧 id 라 competencyId 가 문자열일 수 있다. */
export interface JobRoleCompetency {
  competencyId: string | number | undefined
  name: string
}

export interface CareerNet {
  jobName: string
  summary: string
  syncedAt: string | null
}

export interface JobRoleSource {
  name: string
  baseDate: string | null
}

export interface JobRole {
  id: number
  name: string
  summary: string
  description: string
  coreCompetencies: JobRoleCompetency[]
  exampleTasks: string[]
  careernet: CareerNet | null
  baselineType: string | null
  sources: JobRoleSource[]
}

/** 기준 종류. ERD 초안 v1.3 의 값 목록. */
export type BaselineType = 'POSTING' | 'NCS'

/** 서버 BaselineResponse.Item. status 가 MY_RECORD 면 내 기록이 있는 항목이다. */
export interface RawBaselineItem {
  id?: number | null
  occupationName?: string | null
  unitName?: string | null
  elementName?: string | null
  name?: string | null
  baselineType?: string | null
  source?: string | null
  baseDate?: string | null
  status?: string | null
}

/** 서버 BaselineResponse. source·baseDate 는 항목마다 오고, 최상위에 있으면 그 값을 쓴다. */
export interface RawBaseline {
  jobRoleId?: number | null
  baselineType?: string | null
  source?: string | null
  baseDate?: string | null
  items?: RawBaselineItem[] | null
}

export interface BaselineItem {
  id: number
  name: string
  hasRecord: boolean
}

export interface Baseline {
  baselineType: string | null
  source: string
  baseDate: string | null
  items: BaselineItem[]
}

export interface JobRoleListParams {
  keyword?: string
}
