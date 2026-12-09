// 직무 분석 API (F1305, JL07). 경로와 필드는 API 명세 초안 v1.3 2.5절을 따른다.
// 명세에 정해지지 않은 응답 필드(근거 목록 항목, 브리핑 결과 일부)는 normalize* 에서 한 번에 맞춘다.
import http, { toApiError } from './http'
import type {
  Analysis,
  AnalysisHistoryItem,
  AnalysisHistoryPage,
  AnalysisPeriod,
  AnalysisScore,
  AnalysisStatus,
  Briefing,
  EvidenceItem,
  EvidenceResult,
  EvidenceSourceType,
  HoldReason,
  Quadrant,
  QuadrantInfo,
  RawAnalysis,
  RawAnalysisScore,
  RawBriefing,
  RawEvidenceItem,
  RawEvidenceResponse,
  StatusInfo,
} from '@/types/analysis'
import type { PageResponse } from '@/types/api'
import type { Option } from '@/types/common'

// 4분면 기준 점수. 두 축이 모두 이 값 이상이면 "높음"이다 (API 명세 2.5절 quadrant 설명).
export const QUADRANT_THRESHOLD = 50

// 4분면 이름과 설명. 표시 문구는 Figma 에서 정하기로 했으므로 임시 문구다. tone 은 배지·점 색을 고른다.
// 4분면 칸·칩 이름 뒤에 붙는 두 축의 높낮이(Figma: "더 해 보고 판단 · 선호만 높음"). 이름과 같이 임시 문구다.
export const QUADRANT_HINTS: Record<Quadrant, string> = {
  EXPAND_EXPERIENCE: '선호만 높음',
  NEXT_CANDIDATE: '둘 다 높음',
  LOW_PRIORITY: '둘 다 낮음',
  CHECK_PREFERENCE: '경험만 높음',
}

export const QUADRANTS: Record<Quadrant, QuadrantInfo> = {
  NEXT_CANDIDATE: {
    label: '다시 해 볼 만해요',
    description: '해 본 정도와 다시 하고 싶은 정도가 모두 높아요.',
    tone: 'primary',
  },
  CHECK_PREFERENCE: {
    label: '나와 맞는지 살펴봐요',
    description: '많이 해봤지만 다시 하고 싶은 정도는 낮아요.',
    tone: 'warning',
  },
  EXPAND_EXPERIENCE: {
    label: '더 해 보고 판단',
    description: '다시 하고 싶지만 아직 해본 경험이 적어요.',
    tone: 'success',
  },
  LOW_PRIORITY: {
    label: '지금은 아니에요',
    description: '해 본 정도와 다시 하고 싶은 정도가 모두 낮아요.',
    tone: 'neutral',
  },
}

// 분석 상태: ERD 초안 v1.3 analysis_snapshot.status 의 값 목록.
export const ANALYSIS_STATUSES: Record<AnalysisStatus, StatusInfo> = {
  CURRENT: { label: '최신', tone: 'success' },
  STALE: { label: '다시 분석 필요', tone: 'warning' },
  INVALIDATED: { label: '다시 분석 필요', tone: 'danger' },
}

// 근거 종류: ERD 초안 v1.3 analysis_evidence.source_type 의 값 목록.
export const EVIDENCE_TYPES: Option<EvidenceSourceType>[] = [
  { value: 'EXPERIENCE', label: '경험' },
  { value: 'CHECKIN', label: '체크인' },
  { value: 'RETRO', label: '회고' },
]

// 판단 보류 이유(holdReason). 백엔드 값은 NO_EVIDENCE·DICTIONARY_EMPTY·EXPERIENCE_COUNT_LT_2·PREFERENCE_DAYS_LT_2 이다.
// question(다음 질문 기본 문구)은 이 화면에서 임시로 정했다.
const HOLD_REASONS: Record<HoldReason, { text: string; question: string }> = {
  PREFERENCE_DAYS_LT_2: {
    text: '다시 하고 싶은 정도는 체크인이 2일 이상 쌓이면 보여 드려요.',
    question: '이 직무와 가까운 작업을 하고 나서, 다시 하고 싶은지 1분 체크인으로 남겨 보셨나요?',
  },
  EXPERIENCE_COUNT_LT_2: {
    text: '해 본 정도는 이 직무와 이어지는 경험이 2건 이상 쌓이면 보여 드려요.',
    question: '이 직무와 가까운 작업을 한 적이 있나요? 있다면 경험으로 기록해 보세요.',
  },
  DICTIONARY_EMPTY: {
    text: '이 직무의 역량 사전이 아직 준비되지 않아 점수를 낼 수 없어요. 기록을 더 해도 바뀌지 않아요.',
    question: '',
  },
  NO_EVIDENCE: {
    text: '이 기간에는 이 직무와 이어지는 기록이 없어요.',
    question: '이 직무와 가까운 작업을 해본 적이 있나요? 있다면 경험으로 기록해 보세요.',
  },
}

const UNKNOWN_HOLD: { text: string; question: string } = {
  text: '근거가 더 쌓이면 보여 드려요.',
  question: '',
}

// 서버가 모르는 값을 줘도 깨지지 않게 문자열로 받아 목록에 있는지 본다.
export const isQuadrant = (value: unknown): value is Quadrant =>
  typeof value === 'string' && value in QUADRANTS
const isStatus = (value: unknown): value is AnalysisStatus =>
  typeof value === 'string' && value in ANALYSIS_STATUSES
const isHoldReason = (value: string): value is HoldReason => value in HOLD_REASONS

export const quadrantOf = (value: string | null | undefined): QuadrantInfo | null =>
  isQuadrant(value) ? QUADRANTS[value] : null
export const statusOf = (value: string | null | undefined): StatusInfo =>
  isStatus(value) ? ANALYSIS_STATUSES[value] : ANALYSIS_STATUSES.CURRENT
export const evidenceTypeLabel = (value: string | null | undefined): string =>
  EVIDENCE_TYPES.find((t) => t.value === value)?.label ?? String(value ?? '')

/** holdReason 코드를 사용자 문구로 바꾼다. 코드가 없으면 빈 문자열, 모르는 코드는 일반 문구. */
export function holdReasonText(code: string | null | undefined): string {
  if (!code) return ''
  return (isHoldReason(code) ? HOLD_REASONS[code] : UNKNOWN_HOLD).text
}

/** 근거가 부족한 직무에 보여 줄 기본 "다음 질문". 근거 API 가 nextQuestions 를 주면 그쪽을 먼저 쓴다. */
export function holdQuestion(code: string | null | undefined): string {
  if (!code) return ''
  return (isHoldReason(code) ? HOLD_REASONS[code] : UNKNOWN_HOLD).question
}

/** 점수 표시. 값이 없으면 "근거 부족", 정수가 아니면 소수 첫째 자리까지. */
export function scoreText(value: number | null | undefined): string {
  if (value === null || value === undefined) return '근거 부족'
  return Number.isInteger(value) ? String(value) : value.toFixed(1)
}

/** 표·근거 패널의 점수 표시(Figma "72.0"). 값이 없으면 "근거 부족", 있으면 늘 소수 첫째 자리까지. */
export function scoreFixedText(value: number | null | undefined): string {
  return value === null || value === undefined ? '근거 부족' : value.toFixed(1)
}

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

function formatLocalDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

// 분석 기간 바로 고르기(일). 기본은 14일이다(2026-12-02 결정, 화면 설계서 확인 필요 9번).
export const PERIOD_PRESETS = [7, 14, 30]
export const DEFAULT_PERIOD_DAYS = 14
// 백엔드 AnalysisService.MAX_PERIOD_DAYS 와 같다.
export const MAX_PERIOD_DAYS = 366

/** 오늘 날짜 문자열(YYYY-MM-DD, 브라우저 로컬 날짜). */
export function todayText(today: Date = new Date()): string {
  return formatLocalDate(today)
}

/** 'YYYY-MM-DD' 두 날짜 사이의 날 수(양 끝 포함). 형식이 틀리면 null. */
export function periodDays(
  periodStart: string | null | undefined,
  periodEnd: string | null | undefined,
): number | null {
  const toDay = (text: unknown): number | null => {
    if (typeof text !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return null
    const [y, m, d] = text.split('-').map(Number)
    return Date.UTC(y, m - 1, d) / 86400000
  }
  const start = toDay(periodStart)
  const end = toDay(periodEnd)
  return start === null || end === null ? null : end - start + 1
}

/** 분석 기간을 서버 규칙(시작 ≤ 종료, 종료 ≤ 오늘, 최대 366일)대로 검사한다. 문제가 없으면 빈 문자열. */
export function validatePeriod(
  { periodStart, periodEnd }: AnalysisPeriod,
  today: string = todayText(),
): string {
  const days = periodDays(periodStart, periodEnd)
  if (days === null) return '시작일과 종료일을 모두 골라 주세요.'
  if (days < 1) return '시작일이 종료일보다 늦어요.'
  if (periodEnd > today) return `종료일은 오늘(${today})까지만 고를 수 있어요.`
  if (days > MAX_PERIOD_DAYS) return `기간은 최대 ${MAX_PERIOD_DAYS}일이에요.`
  return ''
}

/** 분석 기간: 오늘까지 최근 days 일(오늘 포함). 날짜는 브라우저의 로컬 날짜 기준이다. */
export function defaultPeriod(
  days: number = DEFAULT_PERIOD_DAYS,
  today: Date = new Date(),
): AnalysisPeriod {
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (days - 1))
  return { periodStart: formatLocalDate(start), periodEnd: formatLocalDate(today) }
}

const toNumberOrNull = (value: unknown): number | null =>
  value === null || value === undefined || Number.isNaN(Number(value)) ? null : Number(value)

// 직무별 점수 한 줄. 두 축 값과 quadrant 가 모두 있어야 4분면에 찍을 수 있다(plottable).
function normalizeScore(score: RawAnalysisScore): AnalysisScore {
  const experienceScore = toNumberOrNull(score.experienceScore)
  const preferenceScore = toNumberOrNull(score.preferenceScore)
  const quadrant = isQuadrant(score.quadrant) ? score.quadrant : null
  return {
    jobRoleId: score.jobRoleId,
    jobRoleName: score.jobRoleName ?? score.name ?? '',
    experienceScore,
    preferenceScore,
    evidenceCount: score.evidenceCount ?? 0,
    preferenceDays: score.preferenceDays ?? 0,
    quadrant,
    holdReason: score.holdReason ?? null,
    plottable: quadrant !== null && experienceScore !== null && preferenceScore !== null,
  }
}

function normalizeAnalysis(data: RawAnalysis): Analysis {
  return {
    id: data.id,
    status: isStatus(data.status) ? data.status : 'CURRENT',
    periodStart: data.periodStart,
    periodEnd: data.periodEnd,
    exploreGoal: data.exploreGoal ?? null,
    scores: (data.scores ?? []).map(normalizeScore),
  }
}

// 분석 이력 한 건(타임라인용). 서버 AnalysisResponse 의 createdAt(시간대 없는 서버 시각)과 직무별 점수를 그대로 둔다.
function normalizeHistoryItem(data: RawAnalysis): AnalysisHistoryItem {
  return { ...normalizeAnalysis(data), createdAt: data.createdAt ?? null }
}

/**
 * GET /analyses?page=&size= — 분석 이력 한 쪽(최신 만든 순). 응답은 { content, page, size, totalElements } 이고 size 는 1~50 이다.
 * 한 건마다 scores[], status, periodStart·periodEnd, createdAt 이 온다.
 * 명세 초안에 배열만 오는 모양도 있어 둘 다 받는다.
 */
export async function listAnalyses({
  page = 0,
  size = 50,
}: { page?: number; size?: number } = {}): Promise<AnalysisHistoryPage> {
  const { data } = await http.get<PageResponse<RawAnalysis> | RawAnalysis[]>('/analyses', {
    params: { page, size },
  })
  const rows = Array.isArray(data) ? data : (data?.content ?? [])
  return {
    content: rows.map(normalizeHistoryItem),
    page: Array.isArray(data) ? page : (data?.page ?? page),
    size: Array.isArray(data) ? size : (data?.size ?? size),
    totalElements: Array.isArray(data) ? rows.length : (data?.totalElements ?? rows.length),
  }
}

/**
 * GET /analyses/latest — 최신 분석 스냅샷. 아직 분석이 없으면 null.
 * "분석 없음" 응답 모양이 명세에 없어서 404 와 빈 응답(204)을 모두 없음으로 본다.
 */
export async function getLatestAnalysis(): Promise<Analysis | null> {
  try {
    const { data } = await http.get<RawAnalysis | ''>('/analyses/latest')
    return data && data.id !== undefined ? normalizeAnalysis(data) : null
  } catch (e) {
    if (toApiError(e).status === 404) return null
    throw e
  }
}

/**
 * POST /analyses — 분석 실행(201 스냅샷). 같은 Idempotency-Key 로 다시 보내면 서버가 같은 분석을 돌려준다.
 * 호출한 쪽은 결과를 getLatestAnalysis() 로 다시 읽는다.
 */
export async function createAnalysis(
  payload: AnalysisPeriod,
  idempotencyKey: string,
): Promise<Analysis | null> {
  const { data } = await http.post<RawAnalysis | ''>('/analyses', payload, {
    headers: { 'Idempotency-Key': idempotencyKey },
  })
  // 명세상 201 응답 본문이 만든 스냅샷이다. 본문이 없으면 null 을 돌려준다.
  return data && data.id !== undefined ? normalizeAnalysis(data) : null
}

// 근거 한 줄. 명세에는 "경험·체크인·회고 링크"만 있고 필드 이름이 없다.
// ERD 의 analysis_evidence(source_type, source_id)를 기준으로 하고, S-08 로 가는 링크용 experienceId 를 따로 받는다.
function normalizeEvidence(item: RawEvidenceItem, index: number): EvidenceItem {
  const sourceType = item.sourceType ?? item.type ?? 'EXPERIENCE'
  const sourceId = item.sourceId ?? item.id
  return {
    key: `${sourceType}-${sourceId ?? index}`,
    sourceType,
    sourceId,
    // 체크인·회고는 어느 경험에 붙었는지 알아야 S-08 로 보낼 수 있다.
    experienceId: item.experienceId ?? (sourceType === 'EXPERIENCE' ? (sourceId ?? null) : null),
    experimentId: item.experimentId ?? null,
    doneDate: item.doneDate ?? item.date ?? '',
    title: item.title ?? item.task ?? item.summary ?? '',
    tags: (item.competencies ?? []).map((tag) => ({
      competencyId: tag.competencyId ?? tag.id,
      name: tag.displayName ?? tag.name ?? '',
      level: tag.level ?? null,
    })),
    reason: item.reason ?? null,
    immersion: item.immersion ?? null,
    retryIntent: item.retryIntent ?? null,
  }
}

/**
 * GET /analyses/{id}/roles/{jobRoleId}/evidence — 한 직무의 근거 목록.
 * 배열 또는 { evidences | items | content, nextQuestions } 모양을 모두 받는다.
 */
export async function getEvidence(analysisId: number, jobRoleId: number): Promise<EvidenceResult> {
  const { data } = await http.get<RawEvidenceResponse>(
    `/analyses/${analysisId}/roles/${jobRoleId}/evidence`,
  )
  const rows = Array.isArray(data) ? data : (data.evidences ?? data.items ?? data.content ?? [])
  return {
    items: rows.map(normalizeEvidence),
    nextQuestions:
      !Array.isArray(data) && Array.isArray(data?.nextQuestions) ? data.nextQuestions : [],
  }
}

// 근거 ID 문자열("EXP-12")을 종류와 번호로 나눈다. 명세의 가상 예시 형식이며 실제 형식은 미정이다.
const EVIDENCE_ID_PATTERN = /^([A-Z]+)-(\d+)$/

/**
 * 브리핑 결과(ai-jobs 의 result)를 화면 모양으로 바꾼다. 필드 모양은 AI 활용 문서 3.1절의 가상 예시를 따른다.
 * evidences 는 문장별 근거 칩이다. 경험(EXP)은 바로 S-08 로 잇는다. 체크인(CHK)은 checkinId 만 두고,
 * 어느 경험에 달렸는지는 화면이 GET /checkins/{id} 로 찾아 잇는다. 나머지는 이름만 보여 준다.
 */
export function normalizeBriefing(result: RawBriefing | null | undefined): Briefing {
  const claims = (result?.claims ?? []).map((claim, index) => ({
    key: index,
    text: claim.text ?? '',
    evidences: (claim.evidenceIds ?? []).map((raw) => {
      const match = EVIDENCE_ID_PATTERN.exec(String(raw))
      return {
        raw: String(raw),
        experienceId: match && match[1] === 'EXP' ? Number(match[2]) : null,
        checkinId: match && match[1] === 'CHK' ? Number(match[2]) : null,
      }
    }),
  }))
  return {
    summary: result?.summary ?? '',
    claims,
    uncertainties: result?.uncertainties ?? [],
    nextQuestions: result?.nextQuestions ?? [],
  }
}
