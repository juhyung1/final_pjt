// D4 직무 비교 결과(JOB_COMPARE) 정리. 서버 result 의 모양 가정은 여기에 모은다. Vue·axios 를 불러오지 않아 노드 테스트로 확인한다.
// 근거 칩은 evidence 맵에서 찾을 수 있는 id 만 그린다(없는 id 는 눌러도 열 원문이 없다).
import type {
  CompareAspect,
  CompareChip,
  CompareItem,
  CompareSide,
  EvidenceType,
  JobCompare,
  RawCompareSide,
  RawJobCompare,
} from '../types/jobCompare.ts'

/** 서버가 주는 관점 순서. 이 순서로 화면에 놓는다. */
export const ASPECT_ORDER: readonly CompareAspect[] = ['WORK', 'COMPETENCY', 'POSTING']

const ASPECT_LABELS: Record<CompareAspect, string> = {
  WORK: '하는 일',
  COMPETENCY: '필요한 역량',
  POSTING: '공고가 요구하는 것',
}

const EVIDENCE_TYPE_LABELS: Record<EvidenceType, string> = {
  NCS: '직무 표준',
  BASE: '기준선 항목',
  REQ: '공고 문장',
}

/** 근거 창 부제: 종류와 출처. 직무 표준은 한국산업인력공단 NCS(공공데이터포털)에서 온 원문이다. */
const EVIDENCE_SOURCE_LABELS: Record<EvidenceType, string> = {
  NCS: '직무 표준 · 한국산업인력공단 NCS (공공데이터포털)',
  BASE: '기준선 항목 · 서버가 정한 신입 기준',
  REQ: '공고 문장 · 채용 공고 원문',
}

/** 결과 화면에 고정해 두는 출처 한 줄. */
export const COMPARE_SOURCE_NOTE =
  '근거: 한국산업인력공단 NCS 직무 표준 · 채용 공고 원문. 문장은 AI가 썼어요.'

/** 기준선 항목이 없을 때 보여 주는 이유. */
export const BASELINE_EMPTY_NOTE = '서버가 정한 기준선이 아직 없는 직무예요.'

const BASELINE_LABEL = '신입 기준선'

/** 근거 종류의 사람 말. 모르는 종류는 "근거"로 보인다. */
export function evidenceTypeLabel(type: string): string {
  return Object.hasOwn(EVIDENCE_TYPE_LABELS, type)
    ? EVIDENCE_TYPE_LABELS[type as EvidenceType]
    : '근거'
}

/** 근거 창 부제(종류 + 출처). 모르는 종류는 "근거"로 보인다. */
export function evidenceSourceLabel(type: string): string {
  return Object.hasOwn(EVIDENCE_SOURCE_LABELS, type)
    ? EVIDENCE_SOURCE_LABELS[type as EvidenceType]
    : '근거'
}

function isAspect(value: unknown): value is CompareAspect {
  return typeof value === 'string' && (ASPECT_ORDER as readonly string[]).includes(value)
}

function isEvidenceType(value: unknown): value is EvidenceType {
  return typeof value === 'string' && Object.hasOwn(EVIDENCE_TYPE_LABELS, value)
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

/**
 * 기준선은 상세 원문이 없어도 실제 항목명이 있으면 그 이름을 보여 준다.
 * 제목이 같은 칩(직무 표준과 기준선 항목이 같은 이름인 경우)은 한 카드에서 먼저 온 것 하나로 합친다.
 */
export function chipsOf(
  ids: readonly string[] | null | undefined,
  evidence: RawJobCompare['evidence'],
): CompareChip[] {
  const chips: CompareChip[] = []
  const seen = new Set<string>()
  const seenTitles = new Set<string>()
  for (const id of Array.isArray(ids) ? ids : []) {
    if (typeof id !== 'string' || seen.has(id)) continue
    const found = evidence && Object.hasOwn(evidence, id) ? evidence[id] : null
    const body = text(found?.text) || (found?.type === 'BASE' ? text(found.title) : '')
    if (!found || !body) continue
    seen.add(id)
    const rawTitle = text(found.title)
    if (rawTitle) {
      if (seenTitles.has(rawTitle)) continue
      seenTitles.add(rawTitle)
    }
    const type: EvidenceType = isEvidenceType(found.type) ? found.type : 'NCS'
    chips.push({ id, type, title: rawTitle || evidenceTypeLabel(type), text: body })
  }
  return chips
}

function sideOf(
  raw: RawCompareSide | null | undefined,
  evidence: RawJobCompare['evidence'],
): CompareSide {
  return { text: text(raw?.text), chips: chipsOf(raw?.evidenceIds, evidence) }
}

/**
 * 서버 result 를 화면 모양으로 바꾼다. 직무 두 개를 못 읽으면 null(화면은 "결과를 읽지 못했어요"를 보인다).
 * 관점은 WORK · COMPETENCY · POSTING 순서로 하나씩만 둔다. 같은 관점이 겹치면 먼저 온 것을 쓴다.
 */
export function normalizeJobCompare(raw: RawJobCompare | null | undefined): JobCompare | null {
  const roles = Array.isArray(raw?.jobRoles) ? raw.jobRoles : []
  const a = roles.find((r) => r?.key === 'a') ?? roles[0]
  const b = roles.find((r) => r?.key === 'b') ?? roles[1]
  if (!a || !b || typeof a.id !== 'number' || typeof b.id !== 'number') return null

  const evidence = raw?.evidence ?? null
  const byAspect = new Map<CompareAspect, CompareItem>()
  for (const item of Array.isArray(raw?.items) ? raw.items : []) {
    if (!isAspect(item?.aspect) || byAspect.has(item.aspect)) continue
    byAspect.set(item.aspect, {
      aspect: item.aspect,
      label: text(item.label) || ASPECT_LABELS[item.aspect],
      a: sideOf(item.a, evidence),
      b: sideOf(item.b, evidence),
    })
  }

  return {
    roles: {
      a: { id: a.id, name: text(a.name) || `직무 ${a.id}` },
      b: { id: b.id, name: text(b.name) || `직무 ${b.id}` },
    },
    summary: text(raw?.summary),
    items: ASPECT_ORDER.flatMap((aspect) => byAspect.get(aspect) ?? []),
    uncertainties: (Array.isArray(raw?.uncertainties) ? raw.uncertainties : [])
      .map(text)
      .filter(Boolean),
    baseline: {
      label: text(raw?.baseline?.label) || BASELINE_LABEL,
      a: chipsOf(raw?.baseline?.a, evidence),
      b: chipsOf(raw?.baseline?.b, evidence),
    },
  }
}
