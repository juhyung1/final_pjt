// 실험 API (JL08): AI 제안 목록·수락, 실험 목록·작성·상세·수정·삭제·상태 변경.
// 경로와 요청 필드는 API 명세 초안 v1.3 2.7절을 따른다. AI 제안 요청(POST /ai-jobs, feature=EXPERIMENT)은 useAiJob 이 맡는다.
// 응답은 백엔드 ExperimentDtos(ProposalResponse·ExperimentResponse·Retrospective)를 따른다. 필드 이름은 normalize* 에서 한 번에 맞춘다.
import http from './http'
import type { FieldError, PageResponse } from '@/types/api'
import type {
  AcceptEdits,
  ChangeableStatus,
  Coaching,
  Experiment,
  ExperimentListParams,
  ExperimentPlanInput,
  ExperimentStatus,
  ExperimentStatusInfo,
  Proposal,
  ProposalEvidence,
  ProposalEvidenceType,
  ProposalList,
  RawCoaching,
  RawExperiment,
  RawProposal,
  RawProposalEvidence,
  RawProposalListResponse,
  RawRetrospective,
  RetryIntentLevel,
  Retrospective,
  RetrospectiveInput,
} from '@/types/experiment'

// 실험 상태: ERD 초안 v1.3 experiment.status 의 값 목록. tone 은 배지 색을 고른다.
export const EXPERIMENT_STATUSES: (ExperimentStatusInfo & { value: ExperimentStatus })[] = [
  { value: 'PLANNED', label: '계획', tone: 'neutral' },
  { value: 'IN_PROGRESS', label: '진행 중', tone: 'primary' },
  { value: 'COMPLETED', label: '완료', tone: 'success' },
  { value: 'STOPPED', label: '중단', tone: 'warning' },
]

export const statusInfo = (value: string | null | undefined): ExperimentStatusInfo =>
  EXPERIMENT_STATUSES.find((s) => s.value === value) ?? {
    value: String(value ?? ''),
    label: String(value ?? ''),
    tone: 'neutral',
  }

// 실험 시간(분) 허용 범위. 명세에 범위가 없어 이 화면에서 임시로 정했다.
export const BUDGET_MIN = 5
export const BUDGET_MAX = 600

// 입력 길이 제한. 명세에 없어 ERD 의 varchar 항목(기대 결과물·판단 기준)에 맞춰 임시로 정했다.
export const TASK_MAX = 500
export const TEXT_MAX = 200
export const STOP_REASON_MAX = 200

/**
 * 계획 입력을 서버 규칙대로 검사한다. 오류가 없으면 빈 배열. 반환 모양은 서버의 fieldErrors 와 같다: [{ field, reason }]
 * 규칙: 직무(작성할 때만)·할 일·시간(정수, 범위 안) 필수. 기대 결과물·판단 기준은 있으면 길이만 본다.
 */
export function validatePlan(
  payload: ExperimentPlanInput,
  { requireJobRole = false }: { requireJobRole?: boolean } = {},
): FieldError[] {
  const errors: FieldError[] = []
  if (requireJobRole && !payload.jobRoleId) {
    errors.push({ field: 'jobRoleId', reason: '직무를 골라 주세요.' })
  }
  const task = (payload.task ?? '').trim()
  if (!task) errors.push({ field: 'task', reason: '할 일을 적어 주세요.' })
  else if (task.length > TASK_MAX) {
    errors.push({ field: 'task', reason: `할 일은 ${TASK_MAX}자까지 적을 수 있어요.` })
  }
  const minutes = Number(payload.budgetMinutes)
  if (
    payload.budgetMinutes === '' ||
    payload.budgetMinutes === null ||
    !Number.isInteger(minutes)
  ) {
    errors.push({ field: 'budgetMinutes', reason: '시간을 분 단위 정수로 적어 주세요.' })
  } else if (minutes < BUDGET_MIN || minutes > BUDGET_MAX) {
    errors.push({
      field: 'budgetMinutes',
      reason: `시간은 ${BUDGET_MIN}분에서 ${BUDGET_MAX}분 사이로 적어 주세요.`,
    })
  }
  const textFields: { field: 'expectedOutput' | 'criterion'; label: string }[] = [
    { field: 'expectedOutput', label: '기대 결과물' },
    { field: 'criterion', label: '성공 기준' },
  ]
  for (const { field, label } of textFields) {
    if ((payload[field] ?? '').length > TEXT_MAX) {
      errors.push({ field, reason: `${label}은 ${TEXT_MAX}자까지 적을 수 있어요.` })
    }
  }
  return errors
}

function cleanParams(params: ExperimentListParams = {}): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined),
  )
}

// 제안 근거 종류. 백엔드가 AI 작업 입력에서 채운다(모델이 쓴 글이 아니다): 경험(EXP-)·체크인(CHK-)·공고 요구 문장(REQ-).
export const PROPOSAL_EVIDENCE_TYPES: Record<ProposalEvidenceType, string> = {
  EXPERIENCE: '경험',
  CHECKIN: '체크인',
  POSTING: '공고 문장',
}

const isEvidenceType = (value: string): value is ProposalEvidenceType =>
  value in PROPOSAL_EVIDENCE_TYPES

/** 근거 종류의 한글 이름. 모르는 종류면 빈 문자열. */
export const proposalEvidenceLabel = (type: string): string =>
  isEvidenceType(type) ? PROPOSAL_EVIDENCE_TYPES[type] : ''

// 제안 근거 한 건(백엔드 ExperimentPrompt): { id: "EXP-3", sourceType, sourceId, title, experienceId | postingId }.
// sourceId 는 종류마다 다른 번호다(경험 id · 체크인 id · 공고 요구 id). 링크는 경험·체크인이면 experienceId(S-08),
// 공고 문장이면 postingId(S-20)로 건다. 2026-12-03 전에 받은 제안에는 이 값이 없어 경험만 sourceId 로 잇는다.
function normalizeEvidence(item: RawProposalEvidence, index: number): ProposalEvidence {
  const sourceType = item.sourceType ?? 'EXPERIENCE'
  const sourceId = item.sourceId ?? null
  return {
    key: item.id ?? `${sourceType}-${sourceId ?? index}`,
    sourceType,
    experienceId: item.experienceId ?? (sourceType === 'EXPERIENCE' ? sourceId : null),
    postingId: sourceType === 'POSTING' ? (item.postingId ?? null) : null,
    title: item.title ?? '',
  }
}

function normalizeProposal(item: RawProposal): Proposal {
  return {
    id: item.id,
    aiJobId: item.aiJobId ?? null,
    jobRoleId: item.jobRoleId ?? null,
    jobRoleName: item.jobRoleName ?? '',
    task: item.task ?? '',
    reason: item.reason ?? '',
    budgetMinutes: item.budgetMinutes ?? null,
    expectedOutput: item.expectedOutput ?? '',
    criterion: item.criterion ?? '',
    retroQuestion: item.retroQuestion ?? '',
    // 이미 수락한 제안이면 그때 만든 실험 id. 없으면 null.
    experimentId: item.experimentId ?? null,
    evidence: (item.evidence ?? item.evidences ?? []).map(normalizeEvidence),
  }
}

function normalizeRetrospective(r: RawRetrospective | null | undefined): Retrospective | null {
  if (!r) return null
  return {
    actual: r.actual ?? '',
    outputLink: r.outputLink ?? null,
    outputLinks: r.outputLinks?.length ? r.outputLinks : r.outputLink ? [r.outputLink] : [],
    difficulty: r.difficulty ?? null,
    retryIntent: r.retryIntent ?? null,
    createdAt: r.createdAt ?? null,
  }
}

function normalizeExperiment(item: RawExperiment): Experiment {
  return {
    id: item.id,
    jobRoleId: item.jobRoleId ?? null,
    jobRoleName: item.jobRoleName ?? '',
    proposalId: item.proposalId ?? null,
    task: item.task ?? '',
    budgetMinutes: item.budgetMinutes ?? null,
    expectedOutput: item.expectedOutput ?? '',
    criterion: item.criterion ?? '',
    status: item.status ?? 'PLANNED',
    stopReason: item.stopReason ?? null,
    beforeSnapshotId: item.beforeSnapshotId ?? null,
    afterSnapshotId: item.afterSnapshotId ?? null,
    // 회고는 상세·목록 응답에 함께 온다(없으면 null). S-14 가 완료한 실험의 회고로 보여 준다.
    retrospective: normalizeRetrospective(item.retrospective),
  }
}

/**
 * GET /experiment-proposals?aiJobId= — AI 가 만든 제안 목록. 응답은 { content, availableMinutes } 이고 배열로 와도 받는다.
 * availableMinutes 는 제안할 때 쓴 주간 가용 시간(안내 문구용)이다. 작업이 아직 안 끝났으면 409(AI_JOB_NOT_SUCCEEDED),
 * 근거가 지워진 분석이면 409(ANALYSIS_INVALIDATED)다.
 */
export async function listProposals(aiJobId: number | string): Promise<ProposalList> {
  const { data } = await http.get<RawProposalListResponse>('/experiment-proposals', {
    params: { aiJobId },
  })
  const rows = Array.isArray(data) ? data : (data.content ?? data.proposals ?? [])
  return {
    proposals: rows.map(normalizeProposal),
    availableMinutes: Array.isArray(data) ? null : (data.availableMinutes ?? null),
  }
}

/**
 * POST /experiment-proposals/{id}/accept — 제안 수락(201 실험). 같은 Idempotency-Key 나 이미 수락한 제안이면 기존 실험을 돌려준다.
 * 고친 값이 있으면 { task, budgetMinutes } 만 본문에 보내고, 이대로 수락이면 본문 없이 보낸다.
 */
export async function acceptProposal(
  id: number,
  idempotencyKey: string,
  edits?: AcceptEdits,
): Promise<Experiment> {
  const { data } = await http.post<RawExperiment>(
    `/experiment-proposals/${id}/accept`,
    edits ?? {},
    {
      headers: { 'Idempotency-Key': idempotencyKey },
    },
  )
  return normalizeExperiment(data)
}

/** GET /experiments?status= — 내 실험 페이지. { content, page, size, totalElements } */
export async function listExperiments(
  params?: ExperimentListParams,
): Promise<PageResponse<Experiment>> {
  const { data } = await http.get<PageResponse<RawExperiment>>('/experiments', {
    params: cleanParams(params),
  })
  return { ...data, content: (data.content ?? []).map(normalizeExperiment) }
}

/** GET /experiments/{id} */
export async function getExperiment(id: number | string): Promise<Experiment> {
  const { data } = await http.get<RawExperiment>(`/experiments/${id}`)
  return normalizeExperiment(data)
}

/** POST /experiments — 직접 작성(201). 본문: jobRoleId, task, budgetMinutes, expectedOutput, criterion */
export async function createExperiment(payload: ExperimentPlanInput): Promise<Experiment> {
  const { data } = await http.post<RawExperiment>('/experiments', payload)
  return normalizeExperiment(data)
}

/** PATCH /experiments/{id} — 계획 수정 */
export async function updateExperiment(
  id: number,
  payload: ExperimentPlanInput,
): Promise<Experiment> {
  const { data } = await http.patch<RawExperiment>(`/experiments/${id}`, payload)
  return normalizeExperiment(data)
}

/** DELETE /experiments/{id} (204) */
export async function deleteExperiment(id: number): Promise<void> {
  await http.delete(`/experiments/${id}`)
}

/**
 * PATCH /experiments/{id}/status — 시작(IN_PROGRESS)·중단(STOPPED). 잘못된 전이는 409.
 * COMPLETED 는 회고 저장(PUT /experiments/{id}/retrospective)이 한다. 이 화면에서는 보내지 않는다.
 */
export async function changeExperimentStatus(
  id: number,
  status: ChangeableStatus,
  stopReason?: string,
): Promise<Experiment> {
  const body = stopReason ? { status, stopReason } : { status }
  const { data } = await http.patch<RawExperiment>(`/experiments/${id}/status`, body)
  return normalizeExperiment(data)
}

// --- 회고 (F1317, JL09) ---

/**
 * POST /experiments/{id}/after-snapshot — 회고 후 분석을 지금 기록으로 다시 만든다(완료된 실험만, 본문 없음).
 * 회고를 저장할 때 한 번 만든 뒤에는 경험·체크인을 더해도 비교 숫자가 바뀌지 않아서, 기록을 더한 뒤에 불러야 새 기록이 들어간다.
 * 200 이면 실험(ExperimentResponse)을 돌려주고 afterSnapshotId 가 새 분석 id 다. 오늘 만든 최신 분석이면 같은 id 를 그대로 준다(여러 번 불러도 안전).
 * 완료가 아니면 409 EXPERIMENT_NOT_COMPLETED, 없거나 남의 실험이면 404 EXPERIMENT_NOT_FOUND. 이전 분석(beforeSnapshotId)과 회고는 그대로다.
 * 다시 만든 뒤에는 GET /analyses/compare?before={beforeSnapshotId}&after={afterSnapshotId} 로 비교를 새로 읽는다.
 */
export async function rebuildAfterSnapshot(id: number | string): Promise<Experiment> {
  const { data } = await http.post<RawExperiment>(`/experiments/${id}/after-snapshot`)
  return normalizeExperiment(data)
}

// 회고 입력 길이 제한. 명세에 없어 ERD 의 컬럼(actual: text, output_link·difficulty: varchar)에 맞춰 임시로 정했다.
export const RETRO_ACTUAL_MAX = 2000
export const RETRO_LINK_MAX = 500
export const RETRO_DIFFICULTY_MAX = 200

// 다시 하고 싶은 정도 1~5 (ERD retrospective.retry_intent "1~5"). 단계 이름은 이 화면에서 임시로 정했다.
export const RETRY_INTENT_LEVELS: RetryIntentLevel[] = [
  { value: 1, label: '1', hint: '다시 하고 싶지 않아요' },
  { value: 2, label: '2', hint: '별로 하고 싶지 않아요' },
  { value: 3, label: '3', hint: '보통이에요' },
  { value: 4, label: '4', hint: '다시 하고 싶어요' },
  { value: 5, label: '5', hint: '꼭 다시 하고 싶어요' },
]

// http(s) 주소인지 URL 로 해석해서 본다. 정규식만 쓰면 https://? 같은 깨진 주소도 통과한다.
function isHttpUrl(value: string): boolean {
  if (/\s/.test(value)) return false
  try {
    const url = new URL(value)
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.hostname.length > 0
  } catch {
    return false
  }
}

/**
 * 회고 입력을 서버 규칙대로 검사한다. 오류가 없으면 빈 배열. 반환 모양은 서버의 fieldErrors 와 같다: [{ field, reason }]
 * 규칙: 실제 한 일만 필수. 결과물 링크는 있으면 http(s) 주소여야 한다. 어려웠던 점·다시 하고 싶은 정도는 건너뛸 수 있다(null).
 */
export function validateRetrospective(payload: RetrospectiveInput): FieldError[] {
  const errors: FieldError[] = []
  const actual = (payload.actual ?? '').trim()
  if (!actual) errors.push({ field: 'actual', reason: '실제로 한 일을 적어 주세요.' })
  else if (actual.length > RETRO_ACTUAL_MAX) {
    errors.push({
      field: 'actual',
      reason: `실제로 한 일은 ${RETRO_ACTUAL_MAX}자까지 적을 수 있어요.`,
    })
  }
  const link = (payload.outputLink ?? '').trim()
  if (link && !isHttpUrl(link)) {
    errors.push({
      field: 'outputLink',
      reason: 'http:// 또는 https://로 시작하는 링크를 적어 주세요.',
    })
  } else if (link.length > RETRO_LINK_MAX) {
    errors.push({ field: 'outputLink', reason: `링크는 ${RETRO_LINK_MAX}자까지 적을 수 있어요.` })
  }
  ;(payload.extraLinks ?? []).forEach((extra, index) => {
    const value = extra.trim()
    if (value && !isHttpUrl(value)) {
      errors.push({
        field: `extraLinks.${index}`,
        reason: 'http:// 또는 https://로 시작하는 링크를 적어 주세요.',
      })
    } else if (value.length > RETRO_LINK_MAX) {
      errors.push({
        field: `extraLinks.${index}`,
        reason: `링크는 ${RETRO_LINK_MAX}자까지 적을 수 있어요.`,
      })
    }
  })
  if ((payload.difficulty ?? '').length > RETRO_DIFFICULTY_MAX) {
    errors.push({
      field: 'difficulty',
      reason: `어려웠던 점은 ${RETRO_DIFFICULTY_MAX}자까지 적을 수 있어요.`,
    })
  }
  const intent = payload.retryIntent
  if (
    intent !== null &&
    intent !== undefined &&
    !(Number.isInteger(intent) && intent >= 1 && intent <= 5)
  ) {
    errors.push({ field: 'retryIntent', reason: '1에서 5 사이로 골라 주세요.' })
  }
  return errors
}

/**
 * PUT /experiments/{id}/retrospective — 회고 저장. 저장하면 서버가 실험을 완료로 바꾸고 재분석을 요청한다(200).
 * 응답은 완료된 실험(회고 포함)이다. 이미 완료됐고 같은 회고를 다시 보내면 200 이라 재시도해도 안전하다.
 * 진행 중이 아니거나 다른 회고로 다시 보내면 409(EXPERIMENT_NOT_IN_PROGRESS), 입력 오류는 400(fieldErrors).
 */
export async function saveRetrospective(
  id: number | string,
  payload: RetrospectiveInput,
): Promise<Experiment> {
  // 서버 계약은 링크 하나(outputLink)다. 첫 링크만 그 칸으로 보내고, 여러 개를 적었으면 전체를 outputLinks 로 같이 실어 보낸다.
  // 지금 서버는 outputLinks 를 무시하므로 저장되는 것은 첫 링크뿐이고 나머지는 mock 이 저장한다(docs 의 임시 처리 목록).
  const links = [payload.outputLink ?? '', ...(payload.extraLinks ?? [])]
    .map((link) => link.trim())
    .filter(Boolean)
  const body = {
    actual: payload.actual.trim(),
    outputLink: links[0] ?? null,
    ...(links.length > 1 ? { outputLinks: links } : {}),
    difficulty: payload.difficulty?.trim() || null,
    retryIntent: payload.retryIntent ?? null,
  }
  const { data } = await http.put<RawExperiment>(`/experiments/${id}/retrospective`, body)
  return normalizeExperiment(data)
}

// AI 근거 ID 문자열("EXP-12")을 종류와 번호로 나눈다. 백엔드 RetroPrompt 가 만든다: RETRO-회고id · EXP-경험id · CHK-체크인id.
const EVIDENCE_ID_PATTERN = /^([A-Z]+)-(\d+)$/

/**
 * 회고 코칭 결과(ai-jobs 의 result, feature=RETRO)를 화면 모양으로 바꾼다.
 * 백엔드 RetroValidator 가 { experimentId, analysisId, summary, claims: [{ text, evidenceIds }], nextActions: [문자열], promptVersion } 으로 돌려준다.
 * claims 는 1~5개이고 모두 근거가 1개 이상이다. 경험(EXP)은 S-08 로, 회고(RETRO)는 S-14 로 이어 주고 체크인(CHK)은 이름만 보여 준다.
 */
export function normalizeCoaching(
  result: RawCoaching | null | undefined,
  experimentId: number | null = null,
): Coaching {
  const claims = (result?.claims ?? []).map((claim, index) => ({
    key: index,
    text: claim.text ?? '',
    evidences: (claim.evidenceIds ?? []).map((raw) => {
      const match = EVIDENCE_ID_PATTERN.exec(String(raw))
      const kind = match ? match[1] : ''
      const number = match ? Number(match[2]) : null
      return {
        raw: String(raw),
        kind,
        experienceId: kind === 'EXP' ? number : null,
        // RETRO-N 의 N 은 회고 id 라서 실험 id 로 쓰지 않는다. 코칭은 이 실험의 회고에 대한 것이므로
        // 회고 근거는 화면이 넘겨준 이 실험(experimentId)으로 잇는다.
        experimentId: kind === 'RETRO' ? experimentId : null,
      }
    }),
  }))
  return {
    summary: result?.summary ?? '',
    claims,
    nextActions: Array.isArray(result?.nextActions) ? result.nextActions : [],
  }
}
