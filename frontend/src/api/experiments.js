// 실험 API (JL08): AI 제안 목록·수락, 실험 목록·작성·상세·수정·삭제·상태 변경.
// 경로와 요청 필드는 API 명세 초안 v1.3 2.7절을 따른다. AI 제안 요청(POST /ai-jobs, feature=EXPERIMENT)은 useAiJob 이 맡는다.
// 응답 필드 이름이 명세에 정해지지 않은 곳(직무 이름, 제안 근거, 회고 포함 여부)은 normalize* 에서 한 번에 맞춘다.
import http from './http'

// 실험 상태: ERD 초안 v1.3 experiment.status 의 값 목록. tone 은 배지 색을 고른다.
export const EXPERIMENT_STATUSES = [
  { value: 'PLANNED', label: '계획', tone: 'neutral' },
  { value: 'IN_PROGRESS', label: '진행 중', tone: 'primary' },
  { value: 'COMPLETED', label: '완료', tone: 'success' },
  { value: 'STOPPED', label: '중단', tone: 'warning' },
]

export const statusInfo = (value) =>
  EXPERIMENT_STATUSES.find((s) => s.value === value) ?? {
    value,
    label: String(value ?? ''),
    tone: 'neutral',
  }

// 실험 시간(분) 허용 범위. 명세에 범위가 없어 이 화면에서 임시로 정했다.
export const BUDGET_MIN = 5
export const BUDGET_MAX = 600

// 입력 길이 제한. 명세에 없어 ERD 의 varchar 항목(기대 결과물·판단 기준)에 맞춰 임시로 정했다.
export const TEXT_MAX = 200
export const TASK_MAX = 500
export const STOP_REASON_MAX = 200

/**
 * 계획 입력을 서버 규칙대로 검사한다. 오류가 없으면 빈 배열. 반환 모양은 서버의 fieldErrors 와 같다: [{ field, reason }]
 * 규칙: 직무(작성할 때만)·할 일·시간(정수, 범위 안) 필수. 기대 결과물·판단 기준은 있으면 길이만 본다.
 * @param {{jobRoleId?: number|string|null, task: string, budgetMinutes: number|string, expectedOutput?: string, criterion?: string}} payload
 * @param {{ requireJobRole?: boolean }} [options]
 */
export function validatePlan(payload, { requireJobRole = false } = {}) {
  const errors = []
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
  for (const [field, label] of [
    ['expectedOutput', '기대 결과물'],
    ['criterion', '판단 기준'],
  ]) {
    if ((payload[field] ?? '').length > TEXT_MAX) {
      errors.push({ field, reason: `${label}은 ${TEXT_MAX}자까지 적을 수 있어요.` })
    }
  }
  return errors
}

function cleanParams(params = {}) {
  return Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined),
  )
}

// 제안 근거: 명세에 필드가 없다. "근거: 기록 3건 (보기)"를 그리려고 { sourceType, sourceId, experienceId, title } 배열을 가정한다.
function normalizeEvidence(item, index) {
  const sourceType = item.sourceType ?? 'EXPERIENCE'
  const sourceId = item.sourceId ?? item.id
  return {
    key: `${sourceType}-${sourceId ?? index}`,
    sourceType,
    experienceId: item.experienceId ?? (sourceType === 'EXPERIENCE' ? sourceId : null),
    title: item.title ?? '',
  }
}

function normalizeProposal(item) {
  return {
    id: item.id,
    aiJobId: item.aiJobId ?? null,
    jobRoleId: item.jobRoleId ?? null,
    jobRoleName: item.jobRoleName ?? '',
    task: item.task ?? '',
    budgetMinutes: item.budgetMinutes ?? null,
    expectedOutput: item.expectedOutput ?? '',
    criterion: item.criterion ?? '',
    retroQuestion: item.retroQuestion ?? '',
    evidence: (item.evidence ?? item.evidences ?? []).map(normalizeEvidence),
  }
}

function normalizeRetrospective(r) {
  if (!r) return null
  return {
    actual: r.actual ?? '',
    outputLink: r.outputLink ?? null,
    difficulty: r.difficulty ?? null,
    retryIntent: r.retryIntent ?? null,
    createdAt: r.createdAt ?? null,
  }
}

function normalizeExperiment(item) {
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
    // 회고가 상세 응답에 함께 오는지는 명세에 없다. 오면 S-14 가 완료한 실험의 회고로 보여 준다.
    retrospective: normalizeRetrospective(item.retrospective),
  }
}

/**
 * GET /experiment-proposals?aiJobId= — AI 가 만든 제안 목록. 배열 또는 { content | proposals, availableMinutes } 를 받는다.
 * availableMinutes(주간 가용 시간)는 안내 문구용이고 명세에 없다. 오면 보여 주고 안 오면 뺀다.
 * @returns {Promise<{ proposals: Array, availableMinutes: number|null }>}
 */
export async function listProposals(aiJobId) {
  const { data } = await http.get('/experiment-proposals', { params: { aiJobId } })
  const rows = Array.isArray(data) ? data : (data.content ?? data.proposals ?? [])
  return {
    proposals: rows.map(normalizeProposal),
    availableMinutes: Array.isArray(data) ? null : (data.availableMinutes ?? null),
  }
}

/**
 * POST /experiment-proposals/{id}/accept — 제안 수락(201 실험). 같은 Idempotency-Key 나 이미 수락한 제안이면 기존 실험을 돌려준다.
 * 고친 값이 있으면 { task, budgetMinutes } 만 본문에 보내고, 이대로 수락이면 본문 없이 보낸다.
 * @param {number} id
 * @param {string} idempotencyKey
 * @param {{task?: string, budgetMinutes?: number}} [edits]
 */
export async function acceptProposal(id, idempotencyKey, edits) {
  const { data } = await http.post(`/experiment-proposals/${id}/accept`, edits ?? {}, {
    headers: { 'Idempotency-Key': idempotencyKey },
  })
  return normalizeExperiment(data)
}

/** GET /experiments?status= — 내 실험 페이지. { content, page, size, totalElements } */
export async function listExperiments(params) {
  const { data } = await http.get('/experiments', { params: cleanParams(params) })
  return { ...data, content: (data.content ?? []).map(normalizeExperiment) }
}

/** GET /experiments/{id} */
export async function getExperiment(id) {
  const { data } = await http.get(`/experiments/${id}`)
  return normalizeExperiment(data)
}

/** POST /experiments — 직접 작성(201). 본문: jobRoleId, task, budgetMinutes, expectedOutput, criterion */
export async function createExperiment(payload) {
  const { data } = await http.post('/experiments', payload)
  return normalizeExperiment(data)
}

/** PATCH /experiments/{id} — 계획 수정 */
export async function updateExperiment(id, payload) {
  const { data } = await http.patch(`/experiments/${id}`, payload)
  return normalizeExperiment(data)
}

/** DELETE /experiments/{id} (204) */
export async function deleteExperiment(id) {
  await http.delete(`/experiments/${id}`)
}

/**
 * PATCH /experiments/{id}/status — 시작(IN_PROGRESS)·중단(STOPPED). 잘못된 전이는 409.
 * COMPLETED 는 회고 저장(PUT /experiments/{id}/retrospective)이 한다. 이 화면에서는 보내지 않는다.
 * @param {number} id
 * @param {'IN_PROGRESS'|'STOPPED'} status
 * @param {string} [stopReason]
 */
export async function changeExperimentStatus(id, status, stopReason) {
  const body = stopReason ? { status, stopReason } : { status }
  const { data } = await http.patch(`/experiments/${id}/status`, body)
  return normalizeExperiment(data)
}
