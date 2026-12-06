// 분석 전후 비교(JL10 축소판) 타입. 근거: CompareResponse.java(Snapshot·Role·Change·NewEvidence)와 API 명세 초안 v1.3 2.5절.
import type { Quadrant, QuadrantTone } from '@/types/analysis'

/** 서버 CompareResponse.Change<T>. 근거 부족인 쪽은 null. */
export interface RawChange<T> {
  before?: T | null
  after?: T | null
}

/** 서버 CompareResponse.Snapshot. */
export interface RawCompareSnapshot {
  id?: number | null
  status?: string
  createdAt?: string | null
  periodStart?: string | null
  periodEnd?: string | null
}

/** 서버 CompareResponse.Role. 점수는 서버가 숫자로 주지만 문자열로 와도 받는다. */
export interface RawCompareRole {
  jobRoleId: number
  jobRoleName?: string
  experience?: RawChange<number | string>
  preference?: RawChange<number | string>
  quadrant?: RawChange<string>
  holdReason?: RawChange<string>
}

/** 서버 CompareResponse.NewEvidence. 앞쪽 몇 개는 서버에 없는 옛 이름이라 normalize 에서 한 번에 맞춘다. */
export interface RawCompareEvidence {
  sourceType?: string
  type?: string
  sourceId?: number
  id?: number
  jobRoleId?: number | null
  experienceId?: number | null
  experimentId?: number | null
  title?: string
  task?: string
  summary?: string
  date?: string
  doneDate?: string
}

/** GET /analyses/compare 응답. roles 대신 changes 로 와도 받는다. */
export interface RawCompare {
  before?: RawCompareSnapshot | null
  after?: RawCompareSnapshot | null
  roles?: RawCompareRole[]
  changes?: RawCompareRole[]
  newEvidence?: RawCompareEvidence[]
}

export interface Pair<T> {
  before: T
  after: T
}

/** 점수 변화 종류. unknown: 둘 다 미확인, new: 미확인→값, lost: 값→미확인. */
export type ScoreChangeKind = 'up' | 'down' | 'same' | 'new' | 'lost' | 'unknown'

export interface ScoreChange {
  kind: ScoreChangeKind
  text: string
}

/** 4분면 칩 표시 정보. 근거 부족(null)은 label '근거 부족' 이다. */
export interface QuadrantLabel {
  label: string
  tone: QuadrantTone
}

export interface CompareSnapshot {
  id: number | null
  /** CURRENT·STALE·INVALIDATED. 후 분석이 STALE 이면 분석 뒤에 고친 기록이 새 근거에서 빠져 있다. */
  status: string
  createdAt: string | null
  periodStart: string | null
  periodEnd: string | null
}

/** 직무별 변화 한 줄: 두 축 점수의 전·후와 4분면의 전·후. */
export interface CompareRole {
  jobRoleId: number
  jobRoleName: string
  experience: Pair<number | null>
  preference: Pair<number | null>
  quadrant: Pair<Quadrant | null>
  holdReason: Pair<string | null>
  experienceChange: ScoreChange
  preferenceChange: ScoreChange
  quadrantChanged: boolean
}

export interface CompareEvidence {
  key: string
  sourceType: string
  jobRoleId: number | null
  experienceId: number | null
  experimentId: number | null
  title: string
  date: string
}

export interface Compare {
  before: CompareSnapshot | null
  after: CompareSnapshot | null
  role: CompareRole | null
  /** 비교한 두 분석의 모든 직무(S-16 "역할별 변화" 표). 요청한 직무는 role 과 같은 값이다. */
  roles: CompareRole[]
  newEvidence: CompareEvidence[]
}
