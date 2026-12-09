// 분석 전후 비교 API (JL10 축소판). GET /analyses/compare?before=&after= 를 부른다.
// 응답은 백엔드 CompareResponse 이다: { before, after, roles, newEvidence }. 필드 이름은 normalizeCompare 에서 맞춘다.
// 4분면 이름과 점수 표시는 분석 화면(api/analyses.ts)과 같은 것을 쓴다. 문구는 한 곳에서만 고친다.
import http from './http'
import { QUADRANTS, holdReasonText, isQuadrant, quadrantOf, scoreText } from './analyses'
import type { Quadrant } from '@/types/analysis'
import type {
  Compare,
  CompareEvidence,
  CompareRole,
  CompareSnapshot,
  Pair,
  QuadrantLabel,
  RawChange,
  RawCompare,
  RawCompareEvidence,
  RawCompareRole,
  RawCompareSnapshot,
  ScoreChange,
} from '@/types/compare'

export { QUADRANTS, holdReasonText, scoreText }

/** 4분면 값(null 이면 근거 부족)을 { label, tone } 으로. */
export const quadrantInfo = (value: string | null | undefined): QuadrantLabel =>
  quadrantOf(value) ?? { label: '근거 부족', tone: 'neutral' }

/**
 * 한 점수의 전 → 후 변화. 소수 첫째 자리까지 비교한다.
 * kind: up · down · same(차이 없음) · new(미확인 → 값) · lost(값 → 미확인) · unknown(둘 다 미확인)
 */
export function scoreChange(before: number | null, after: number | null): ScoreChange {
  if (before === null && after === null) return { kind: 'unknown', text: '근거 부족' }
  if (before === null) return { kind: 'new', text: '새로 확인' }
  if (after === null) return { kind: 'lost', text: '근거 부족으로 바뀜' }
  // 표에 보이는 값(소수 첫째 자리)끼리 빼서, 표의 숫자와 변화 문구가 어긋나지 않게 한다.
  const round1 = (v: number) => Math.round(v * 10) / 10
  const diff = Math.round((round1(after) - round1(before)) * 10) / 10
  if (diff === 0) return { kind: 'same', text: '변화 없음' }
  const size = Math.abs(diff)
  const text = Number.isInteger(size) ? String(size) : size.toFixed(1)
  return diff > 0 ? { kind: 'up', text: `+${text}` } : { kind: 'down', text: `-${text}` }
}

const toNumberOrNull = (value: number | string | null | undefined): number | null =>
  value === null || value === undefined || Number.isNaN(Number(value)) ? null : Number(value)

const pair = (value: RawChange<number | string> | undefined): Pair<number | null> => ({
  before: toNumberOrNull(value?.before),
  after: toNumberOrNull(value?.after),
})

const toQuadrant = (value: string | null | undefined): Quadrant | null =>
  isQuadrant(value) ? value : null

function normalizeSnapshot(
  snapshot: RawCompareSnapshot | null | undefined,
): CompareSnapshot | null {
  if (!snapshot) return null
  return {
    id: snapshot.id ?? null,
    // CURRENT·STALE·INVALIDATED. 후 분석이 STALE 이면 분석 뒤에 고친 기록이 새 근거에서 빠져 있다.
    status: snapshot.status ?? 'CURRENT',
    createdAt: snapshot.createdAt ?? null,
    periodStart: snapshot.periodStart ?? null,
    periodEnd: snapshot.periodEnd ?? null,
  }
}

// 직무별 변화 한 줄: 두 축 점수의 전·후와 4분면의 전·후.
function normalizeRole(role: RawCompareRole): CompareRole {
  const experience = pair(role.experience)
  const preference = pair(role.preference)
  const quadrant = {
    before: toQuadrant(role.quadrant?.before),
    after: toQuadrant(role.quadrant?.after),
  }
  return {
    jobRoleId: role.jobRoleId,
    jobRoleName: role.jobRoleName ?? '',
    experience,
    preference,
    quadrant,
    // 점수가 없을 때의 이유(분석 화면과 같은 코드). 두 축 중 하나라도 없으면 온다.
    holdReason: {
      before: role.holdReason?.before ?? null,
      after: role.holdReason?.after ?? null,
    },
    experienceChange: scoreChange(experience.before, experience.after),
    preferenceChange: scoreChange(preference.before, preference.after),
    quadrantChanged: quadrant.before !== quadrant.after,
  }
}

// 새 근거 한 줄. ERD 의 analysis_evidence(source_type, source_id)를 기준으로 하고,
// S-08 로 가는 링크용 experienceId, 회고를 S-14 로 잇는 experimentId 를 따로 받는다.
function normalizeEvidence(item: RawCompareEvidence, index: number): CompareEvidence {
  const sourceType = item.sourceType ?? item.type ?? 'EXPERIENCE'
  const sourceId = item.sourceId ?? item.id ?? null
  return {
    key: `${sourceType}-${sourceId ?? index}`,
    sourceType,
    jobRoleId: item.jobRoleId ?? null,
    experienceId: item.experienceId ?? (sourceType === 'EXPERIENCE' ? sourceId : null),
    // 회고의 sourceId 는 회고 id 라서 실험 id 로 쓰면 다른 실험이 열린다. experimentId 가 따로 올 때만 링크한다.
    experimentId: item.experimentId ?? null,
    title: item.title ?? item.task ?? item.summary ?? '',
    date: item.doneDate ?? item.date ?? '',
  }
}

/**
 * 비교 응답에서 한 직무의 변화만 골라 화면 모양으로 바꾼다.
 * 실제 응답: { before: {id, status, periodStart, periodEnd, createdAt}, after: {...},
 *   roles: [{ jobRoleId, jobRoleName, experience: {before, after}, preference: {before, after},
 *             quadrant: {before, after}, holdReason: {before, after} }],
 *   newEvidence: [{ sourceType(EXPERIENCE|CHECKIN), sourceId, jobRoleId, experienceId, experimentId(늘 null), title, date }] }
 * 점수·4분면·holdReason 의 전·후는 근거 부족이면 null 이다. roles 는 두 분석 중 한쪽에만 있는 직무도 담는다.
 * 새 근거는 직무마다 한 줄이라 요청한 직무(jobRoleId)의 것만 남긴다. roles 대신 changes 로 와도 받는다.
 */
export function normalizeCompare(
  data: RawCompare | null | undefined,
  jobRoleId: number | string,
): Compare {
  const roles = (data?.roles ?? data?.changes ?? []).map(normalizeRole)
  const role = roles.find((r) => String(r.jobRoleId) === String(jobRoleId)) ?? null
  const newEvidence = (data?.newEvidence ?? [])
    .map(normalizeEvidence)
    .filter((item) => item.jobRoleId === null || String(item.jobRoleId) === String(jobRoleId))
  return {
    before: normalizeSnapshot(data?.before),
    after: normalizeSnapshot(data?.after),
    role,
    roles,
    newEvidence,
  }
}

const CHANGED_KINDS = ['up', 'down', 'new', 'lost']

/** 달라진 점이 하나라도 있는가: 두 축 점수·4분면·점수가 없는 이유가 바뀌었거나 새 근거가 있다. */
export function hasAnyChange(compare: Compare): boolean {
  const role = compare.role
  const changed =
    role !== null &&
    (CHANGED_KINDS.includes(role.experienceChange.kind) ||
      CHANGED_KINDS.includes(role.preferenceChange.kind) ||
      role.quadrantChanged ||
      role.holdReason.before !== role.holdReason.after)
  return changed || compare.newEvidence.length > 0
}

/**
 * GET /analyses/compare?before=&after= — 두 분석의 비교. 한 직무(jobRoleId)의 변화만 돌려준다.
 * 없는 분석이나 남의 분석은 둘 다 404(ANALYSIS_NOT_FOUND)다. before·after 가 없으면 400.
 */
export async function getCompare(
  beforeId: number | string,
  afterId: number | string,
  jobRoleId: number | string,
): Promise<Compare> {
  const { data } = await http.get<RawCompare>('/analyses/compare', {
    params: { before: beforeId, after: afterId },
  })
  return normalizeCompare(data, jobRoleId)
}
