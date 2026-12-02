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
    reason: item.reason ?? '',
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

// --- 회고 (F1317, JL09) ---

// 회고 입력 길이 제한. 명세에 없어 ERD 의 컬럼(actual: text, output_link·difficulty: varchar)에 맞춰 임시로 정했다.
export const RETRO_ACTUAL_MAX = 2000
export const RETRO_LINK_MAX = 500
export const RETRO_DIFFICULTY_MAX = 200

// 다시 하고 싶은 정도 1~5 (ERD retrospective.retry_intent "1~5"). 단계 이름은 이 화면에서 임시로 정했다.
export const RETRY_INTENT_LEVELS = [
  { value: 1, label: '1', hint: '다시 하고 싶지 않아요' },
  { value: 2, label: '2', hint: '별로 하고 싶지 않아요' },
  { value: 3, label: '3', hint: '보통이에요' },
  { value: 4, label: '4', hint: '다시 하고 싶어요' },
  { value: 5, label: '5', hint: '꼭 다시 하고 싶어요' },
]

/**
 * 회고 입력을 서버 규칙대로 검사한다. 오류가 없으면 빈 배열. 반환 모양은 서버의 fieldErrors 와 같다: [{ field, reason }]
 * 규칙: 실제 한 일만 필수. 결과물 링크는 있으면 http(s) 주소여야 한다. 어려웠던 점·다시 하고 싶은 정도는 건너뛸 수 있다(null).
 * @param {{actual: string, outputLink?: string, difficulty?: string, retryIntent?: number|null}} payload
 */
export function validateRetrospective(payload) {
  return collectRetroErrors(payload)
}

// http(s) 주소인지 URL 로 해석해서 본다. 정규식만 쓰면 https://? 같은 깨진 주소도 통과한다.
function isHttpUrl(value) {
  if (/\s/.test(value)) return false
  try {
    const url = new URL(value)
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.hostname.length > 0
  } catch {
    return false
  }
}

function collectRetroErrors(payload) {
  const errors = []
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
      reason: 'http:// 또는 https:// 로 시작하는 주소를 적어 주세요.',
    })
  } else if (link.length > RETRO_LINK_MAX) {
    errors.push({ field: 'outputLink', reason: `링크는 ${RETRO_LINK_MAX}자까지 적을 수 있어요.` })
  }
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
 * 응답은 완료된 실험(회고 포함)이라고 가정한다. 같은 내용을 다시 보내도 결과가 같아서 재시도해도 안전하다.
 * 진행 중이 아닌 실험이면 409, 입력 오류는 400(fieldErrors).
 * @param {number|string} id
 * @param {{actual: string, outputLink?: string, difficulty?: string, retryIntent?: number|null}} payload
 */
export async function saveRetrospective(id, payload) {
  const body = {
    actual: payload.actual.trim(),
    outputLink: payload.outputLink?.trim() || null,
    difficulty: payload.difficulty?.trim() || null,
    retryIntent: payload.retryIntent ?? null,
  }
  const { data } = await http.put(`/experiments/${id}/retrospective`, body)
  return normalizeExperiment(data)
}

// AI 근거 ID 문자열("EXP-12")을 종류와 번호로 나눈다. 명세의 가상 예시 형식이며 실제 형식은 미정이다.
const EVIDENCE_ID_PATTERN = /^([A-Z]+)-(\d+)$/

/**
 * 회고 코칭 결과(ai-jobs 의 result, feature=RETRO)를 화면 모양으로 바꾼다.
 * RETRO 의 출력 스키마는 AI 활용 문서 3.3절에 "작성 예정"이다. "회고 후에는 전후 근거와 다음 행동"(같은 문서 표)에 맞춰
 * { summary, claims: [{ text, evidenceIds }], nextActions: [문자열] } 로 가정했고, 브리핑 결과(3.1절)의 모양을 따랐다.
 * 경험(EXP)은 S-08 로, 회고(RETRO)는 S-14 로 이어 주고 나머지 근거는 이름만 보여 준다.
 */
export function normalizeCoaching(result, experimentId = null) {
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
