// 직무 분석 타입. 근거: AnalysisResponse.java(스냅샷·ScoreResponse), EvidenceResponse.java(근거 목록),
// AnalysisCreateRequest.java 와 API 명세 초안 v1.3 2.5절, AI 활용 문서 3.1절(브리핑 결과, 가상 예시).

/** 분석 상태. ERD 초안 v1.3 analysis_snapshot.status 의 값 목록(AnalysisService 가 조회할 때 정한다). */
export type AnalysisStatus = 'CURRENT' | 'STALE' | 'INVALIDATED'

/** 4분면 이름. ScoreResponse.quadrant: 두 축이 모두 있을 때만 값이 있고 아니면 null. */
export type Quadrant = 'NEXT_CANDIDATE' | 'CHECK_PREFERENCE' | 'EXPAND_EXPERIENCE' | 'LOW_PRIORITY'

/** 판단 보류 이유. 서버 ScoreResponse.holdReason 의 값 목록. */
export type HoldReason =
  'NO_EVIDENCE' | 'DICTIONARY_EMPTY' | 'EXPERIENCE_COUNT_LT_2' | 'PREFERENCE_DAYS_LT_2'

/** 배지·점 색을 고르는 이름. 화면(컴포넌트)이 토큰 색으로 바꾼다. */
export type QuadrantTone = 'primary' | 'warning' | 'success' | 'neutral'
export type StatusTone = 'success' | 'warning' | 'danger'

export interface QuadrantInfo {
  label: string
  description: string
  tone: QuadrantTone
}

export interface StatusInfo {
  label: string
  tone: StatusTone
}

/** 서버 AnalysisResponse.ScoreResponse. 점수는 근거 부족이면 null(화면은 "미확인"). */
export interface RawAnalysisScore {
  jobRoleId: number
  jobRoleName?: string
  /** 옛 mock 이 쓰던 이름. jobRoleName 이 없을 때만 쓴다. */
  name?: string
  experienceScore?: number | string | null
  preferenceScore?: number | string | null
  evidenceCount?: number
  preferenceDays?: number
  quadrant?: string | null
  holdReason?: string | null
}

/** 서버 AnalysisResponse. 날짜는 'YYYY-MM-DD', createdAt 은 시간대 없는 서버 시각. */
export interface RawAnalysis {
  id: number
  status?: string
  periodStart: string
  periodEnd: string
  exploreGoal?: string | null
  formulaVersion?: string
  dictionaryVersion?: string
  createdAt?: string | null
  scores?: RawAnalysisScore[]
}

/** 화면에서 쓰는 직무별 점수 한 줄. plottable 은 4분면에 찍을 수 있는가(두 축 값과 quadrant 가 모두 있음). */
export interface AnalysisScore {
  jobRoleId: number
  jobRoleName: string
  experienceScore: number | null
  preferenceScore: number | null
  evidenceCount: number
  preferenceDays: number
  quadrant: Quadrant | null
  holdReason: string | null
  plottable: boolean
}

/** 화면에서 쓰는 분석 스냅샷. */
export interface Analysis {
  id: number
  status: AnalysisStatus
  periodStart: string
  periodEnd: string
  exploreGoal: string | null
  scores: AnalysisScore[]
}

/** 분석 이력 한 건(타임라인용). */
export interface AnalysisHistoryItem extends Analysis {
  createdAt: string | null
}

/** 분석 기간. 'YYYY-MM-DD' 두 개. POST /analyses 요청 본문(AnalysisCreateRequest)과 같다. */
export interface AnalysisPeriod {
  periodStart: string
  periodEnd: string
}

/** 근거 종류. ERD 초안 v1.3 analysis_evidence.source_type 의 값 목록. */
export type EvidenceSourceType = 'EXPERIENCE' | 'CHECKIN' | 'RETRO'

/** 서버 EvidenceResponse.CompetencyLevel. 명세에 이름 필드가 정해지지 않아 id·displayName 도 받는다. */
export interface RawEvidenceTag {
  competencyId?: number
  id?: number
  displayName?: string
  name?: string
  level?: number | null
}

/** 서버 EvidenceResponse.Item. 앞쪽 몇 개는 서버에 없는 옛 이름이라 normalize 에서 한 번에 맞춘다. */
export interface RawEvidenceItem {
  sourceType?: string
  type?: string
  sourceId?: number
  id?: number
  experienceId?: number | null
  experimentId?: number | null
  doneDate?: string
  date?: string
  title?: string
  task?: string
  summary?: string
  competencies?: RawEvidenceTag[]
  reason?: string | null
  immersion?: number | null
  retryIntent?: number | null
}

/** GET /analyses/{id}/roles/{jobRoleId}/evidence 의 응답. 배열 하나만 오는 모양도 받는다. */
export type RawEvidenceResponse =
  | RawEvidenceItem[]
  | {
      items?: RawEvidenceItem[]
      evidences?: RawEvidenceItem[]
      content?: RawEvidenceItem[]
      nextQuestions?: string[]
    }

export interface EvidenceTag {
  competencyId: number | undefined
  name: string
  level: number | null
}

/** 근거 한 줄(화면 모양). */
export interface EvidenceItem {
  key: string
  sourceType: string
  sourceId: number | undefined
  experienceId: number | null
  experimentId: number | null
  doneDate: string
  title: string
  tags: EvidenceTag[]
  reason: string | null
  immersion: number | null
  retryIntent: number | null
}

export interface EvidenceResult {
  items: EvidenceItem[]
  nextQuestions: string[]
}

/** 브리핑 결과(ai-jobs 의 result). 모양은 AI 활용 문서 3.1절의 가상 예시를 따른다. */
export interface RawBriefing {
  summary?: string
  claims?: { text?: string; evidenceIds?: unknown[] }[]
  uncertainties?: string[]
  nextQuestions?: string[]
}

/** 브리핑 문장 하나가 기대는 근거 칩. 경험(EXP)은 experienceId, 체크아웃(CHK)은 checkinId 를 가진다. */
export interface BriefingEvidence {
  raw: string
  experienceId: number | null
  checkinId: number | null
}

export interface BriefingClaim {
  key: number
  text: string
  evidences: BriefingEvidence[]
}

export interface Briefing {
  summary: string
  claims: BriefingClaim[]
  uncertainties: string[]
  nextQuestions: string[]
}

/** 분석 이력 한 쪽(GET /analyses). 서버 PageResponse 와 같다. */
export interface AnalysisHistoryPage {
  content: AnalysisHistoryItem[]
  page: number
  size: number
  totalElements: number
}

// --- 타임라인(api/analysisTimeline.ts) ---

/** 타임라인이 읽는 직무별 점수 한 줄의 최소 모양. */
export interface TimelineScoreInput {
  jobRoleId: number | string
  experienceScore?: number | string | null
  preferenceScore?: number | string | null
  holdReason?: string | null
}

/** 타임라인이 읽는 분석 한 건의 최소 모양. */
export interface TimelineAnalysis {
  id: number
  status?: string
  periodStart?: string | null
  periodEnd?: string | null
  createdAt?: string | null
  scores?: TimelineScoreInput[]
}

/** 타임라인이 읽는 실험 한 건의 최소 모양(GET /experiments 의 항목 일부). */
export interface TimelineExperiment {
  id: number
  jobRoleId: number | string | null
  task?: string
  status?: string
  beforeSnapshotId: number | null
  afterSnapshotId: number | null
}

export type TimelineAxis = 'experience' | 'preference'
export type TimelineMarkerKind = 'START' | 'COMPLETE'

export interface TimelineMarker {
  experimentId: number
  task: string
  current: boolean
  kind: TimelineMarkerKind
}

export interface TimelinePoint {
  analysisId: number
  status: string
  createdAt: string | null
  periodStart: string | null
  periodEnd: string | null
  experience: number | null
  preference: number | null
  holdReason: string | null
  /** 선과 그래프 점에 쓰는가. 근거가 지워진 분석은 쓰지 않는다. */
  line: boolean
  markers: TimelineMarker[]
}

export interface Timeline {
  points: TimelinePoint[]
  hiddenCount: number
  /** 그래프에 점이 찍히는 분석 수. 2 미만이면 선이 안 그려진다. */
  plotted: number
  /** 보이는 점들의 분석 기간이 서로 다른가. */
  periodsDiffer: boolean
}

export interface TimelineSegmentPoint {
  index: number
  value: number
}

export interface TimelineInput {
  analyses: TimelineAnalysis[]
  experiments?: TimelineExperiment[]
  jobRoleId: number | string
  currentExperimentId?: number | string | null
  limit?: number
}

export interface PageResult<T> {
  content: T[]
  totalElements?: number
}
