// 실험(JL08)·회고(JL09) 타입. 근거: ExperimentDtos.java(ProposalResponse·ExperimentResponse·Retrospective·요청 record),
// ExperimentPrompt.java(제안 근거), RetroValidator 가 돌려주는 회고 코칭 결과, API 명세 초안 v1.3 2.7절.

/** 실험 상태. ERD 초안 v1.3 experiment.status 의 값 목록. */
export type ExperimentStatus = 'PLANNED' | 'IN_PROGRESS' | 'COMPLETED' | 'STOPPED'

/** 상태 배지 색을 고르는 이름. 화면(ExperimentStatusBadge)이 토큰 색으로 바꾼다. */
export type ExperimentTone = 'neutral' | 'primary' | 'success' | 'warning'

/** 상태 하나의 표시 정보. 서버가 모르는 값을 주면 value 가 ExperimentStatus 밖일 수 있어 string 이다. */
export interface ExperimentStatusInfo {
  value: string
  label: string
  tone: ExperimentTone
}

/** 서버 ExperimentDtos.Retrospective. 없으면 null. */
export interface RawRetrospective {
  actual?: string
  outputLink?: string | null
  /** 서버에는 없는 칸(단일 outputLink 계약). 링크를 여러 개 받는 mock 만 준다. */
  outputLinks?: string[] | null
  difficulty?: string | null
  retryIntent?: number | null
  createdAt?: string | null
}

/** 서버 ExperimentDtos.ExperimentResponse. 같은 이름 규칙이라 대부분 그대로지만 빠진 값에 대비해 optional 로 둔다. */
export interface RawExperiment {
  id: number
  jobRoleId?: number | null
  jobRoleName?: string
  proposalId?: number | null
  task?: string
  budgetMinutes?: number | null
  expectedOutput?: string
  criterion?: string
  status?: string
  stopReason?: string | null
  beforeSnapshotId?: number | null
  afterSnapshotId?: number | null
  retrospective?: RawRetrospective | null
}

export interface Retrospective {
  actual: string
  outputLink: string | null
  /** 결과물 링크 전체. 서버가 하나만 저장하면 [outputLink] 하나다. */
  outputLinks: string[]
  difficulty: string | null
  retryIntent: number | null
  createdAt: string | null
}

/** 화면에서 쓰는 실험. status 는 서버 값을 그대로 담는다(모르는 값이어도 깨지지 않게 string). */
export interface Experiment {
  id: number
  jobRoleId: number | null
  jobRoleName: string
  proposalId: number | null
  task: string
  budgetMinutes: number | null
  expectedOutput: string
  criterion: string
  status: string
  stopReason: string | null
  beforeSnapshotId: number | null
  afterSnapshotId: number | null
  retrospective: Retrospective | null
}

/** 제안 근거 종류. 백엔드가 AI 작업 입력에서 채운다: 경험(EXP-)·체크인(CHK-)·공고 요구 문장(REQ-). */
export type ProposalEvidenceType = 'EXPERIENCE' | 'CHECKIN' | 'POSTING'

/** 서버가 ProposalResponse.evidence(JsonNode)에 담는 근거 한 건(ExperimentPrompt). */
export interface RawProposalEvidence {
  id?: string
  sourceType?: string
  sourceId?: number | null
  title?: string
  experienceId?: number | null
  postingId?: number | null
}

/** 서버 ExperimentDtos.ProposalResponse. 근거는 evidence 또는 옛 이름 evidences 로 온다. */
export interface RawProposal {
  id: number
  aiJobId?: number | null
  jobRoleId?: number | null
  jobRoleName?: string
  task?: string
  reason?: string
  budgetMinutes?: number | null
  expectedOutput?: string
  criterion?: string
  retroQuestion?: string
  experimentId?: number | null
  evidence?: RawProposalEvidence[]
  evidences?: RawProposalEvidence[]
}

/** GET /experiment-proposals 응답(ProposalListResponse). 배열 하나만 오는 모양도 받는다. */
export type RawProposalListResponse =
  | RawProposal[]
  | {
      content?: RawProposal[]
      proposals?: RawProposal[]
      availableMinutes?: number | null
    }

export interface ProposalEvidence {
  key: string
  sourceType: string
  experienceId: number | null
  postingId: number | null
  title: string
}

export interface Proposal {
  id: number
  aiJobId: number | null
  jobRoleId: number | null
  jobRoleName: string
  task: string
  reason: string
  budgetMinutes: number | null
  expectedOutput: string
  criterion: string
  retroQuestion: string
  /** 이미 수락한 제안이면 그때 만든 실험 id. 없으면 null. */
  experimentId: number | null
  evidence: ProposalEvidence[]
}

export interface ProposalList {
  proposals: Proposal[]
  availableMinutes: number | null
}

/** 계획 입력. 검사 전의 화면 값이라 직무·시간이 비어 있을 수 있다(서버 CreateRequest·UpdateRequest 와 같은 이름). */
export interface ExperimentPlanInput {
  jobRoleId?: number | string | null
  task: string
  budgetMinutes: number | string
  expectedOutput?: string
  criterion?: string
}

/** 제안 수락 때 고친 값(AcceptRequest). 이대로 수락이면 보내지 않는다. */
export interface AcceptEdits {
  task?: string
  budgetMinutes?: number
}

/** PATCH /experiments/{id}/status 로 바꿀 수 있는 상태. 완료는 회고 저장이 한다. */
export type ChangeableStatus = 'IN_PROGRESS' | 'STOPPED'

/** GET /experiments 의 쿼리. 비어 있는 값은 보내지 않는다. */
export interface ExperimentListParams {
  status?: string
  page?: number
  size?: number
}

/** 회고 입력(RetrospectiveRequest). */
export interface RetrospectiveInput {
  actual: string
  outputLink?: string
  /** 첫 링크 말고 더 적은 링크들("+ 링크 추가"). 서버 계약은 링크 하나라 첫 링크만 outputLink 로 가고 전체는 outputLinks 로 같이 실어 보낸다. */
  extraLinks?: string[]
  difficulty?: string
  retryIntent?: number | null
}

/** 다시 하고 싶은 정도 선택지 한 칸. */
export interface RetryIntentLevel {
  value: number
  label: string
  hint: string
}

/** 회고 코칭 결과(ai-jobs 의 result, feature=RETRO). RetroValidator 가 돌려주는 모양. */
export interface RawCoaching {
  experimentId?: number
  analysisId?: number
  summary?: string
  claims?: { text?: string; evidenceIds?: unknown[] }[]
  nextActions?: string[]
  promptVersion?: string
}

/** 코칭 문장이 기대는 근거 한 건. kind: EXP(경험) · RETRO(회고) · CHK(체크인). */
export interface CoachingEvidence {
  raw: string
  kind: string
  experienceId: number | null
  experimentId: number | null
}

export interface CoachingClaim {
  key: number
  text: string
  evidences: CoachingEvidence[]
}

export interface Coaching {
  summary: string
  claims: CoachingClaim[]
  nextActions: string[]
}
