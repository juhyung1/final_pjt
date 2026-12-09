// D4 직무 비교(POST /ai-jobs feature=JOB_COMPARE) 타입. 근거: 직무 비교 API 계약 초안과 백엔드 JobCompareValidator.body.
// Raw* 는 서버 result 그대로(조금 빠져도 읽도록 모두 선택값), 나머지는 화면이 쓰는 모양이다. 바꾸는 곳은 api/jobCompare.ts 한 곳이다.

/** 비교 관점. 서버는 WORK · COMPETENCY · POSTING 순서로 3개를 준다. */
export type CompareAspect = 'WORK' | 'COMPETENCY' | 'POSTING'

/** 근거 종류. NCS 직무 표준 · BASE 신입 기준선 항목 · REQ 공고 요구 문장. */
export type EvidenceType = 'NCS' | 'BASE' | 'REQ'

export interface RawCompareSide {
  text?: string | null
  evidenceIds?: string[] | null
}

export interface RawCompareItem {
  aspect?: string | null
  label?: string | null
  a?: RawCompareSide | null
  b?: RawCompareSide | null
}

export interface RawCompareEvidence {
  type?: string | null
  title?: string | null
  text?: string | null
}

/** 서버 SUCCEEDED result. summary 는 비면 빠진다. */
export interface RawJobCompare {
  jobRoles?: { key?: string | null; id?: number | null; name?: string | null }[] | null
  summary?: string | null
  items?: RawCompareItem[] | null
  uncertainties?: string[] | null
  baseline?: { label?: string | null; a?: string[] | null; b?: string[] | null } | null
  evidence?: Record<string, RawCompareEvidence | null> | null
}

/** 근거 칩. 눌러 원문(text)을 연다. evidence 맵에 없는 id 는 칩으로 만들지 않는다. */
export interface CompareChip {
  id: string
  type: EvidenceType
  /** 칩에 적는 이름 */
  title: string
  /** 원문 */
  text: string
}

export interface CompareSide {
  text: string
  chips: CompareChip[]
}

export interface CompareItem {
  aspect: CompareAspect
  label: string
  a: CompareSide
  b: CompareSide
}

export interface CompareRole {
  id: number
  name: string
}

/** 화면이 그리는 직무 비교 결과. */
export interface JobCompare {
  roles: { a: CompareRole; b: CompareRole }
  summary: string
  items: CompareItem[]
  uncertainties: string[]
  /** 서버가 주는 신입 기준선. AI 가 쓴 글이 아니다. */
  baseline: { label: string; a: CompareChip[]; b: CompareChip[] }
}
