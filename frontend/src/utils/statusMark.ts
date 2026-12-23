// 상태 표시(BaseStatus)의 모양 목록과, 화면마다 쓰는 상태 값 → 모양 표.
// 색만으로 뜻을 전하지 않게(WCAG 1.4.1) 상태마다 모양이 다르고 글자를 함께 쓴다.
//   todo 빈 점선 원(시작 전·꺼짐) · active 일부 채운 원(진행 중) · on 가운데 점(켜짐·참여 중) · waiting 시계(남이 처리하길 기다림)
//   attention 느낌표(내가 할 일이 있음) · done 체크(끝남) · stopped 가로줄(멈춤·닫힘) · failed X(실패)
export type StatusMark =
  'todo' | 'active' | 'on' | 'waiting' | 'attention' | 'done' | 'stopped' | 'failed'

export interface StatusLook {
  mark: StatusMark
  /** active 일 때 채운 정도(0~1). 단계가 여럿이면 단계마다 더 채운다 */
  fill?: number
}

const UNKNOWN: StatusLook = { mark: 'todo' }

const EXPERIMENT: Record<string, StatusLook> = {
  PLANNED: { mark: 'todo' },
  IN_PROGRESS: { mark: 'active' },
  COMPLETED: { mark: 'done' },
  STOPPED: { mark: 'stopped' },
}

// 지원 흐름: 예정 → 지원함 → 면접 → 합격. 불합격은 화면의 오류가 아니므로 빨강(failed)을 쓰지 않는다.
const APPLICATION: Record<string, StatusLook> = {
  PLANNED: { mark: 'todo' },
  APPLIED: { mark: 'active', fill: 0.33 },
  INTERVIEW: { mark: 'active', fill: 0.67 },
  OFFER: { mark: 'done' },
  REJECTED: { mark: 'stopped' },
}

const SHARE: Record<string, StatusLook> = {
  OPEN: { mark: 'on' },
  EXPIRED: { mark: 'stopped' },
  REVOKED: { mark: 'stopped' },
}

const ANALYSIS: Record<string, StatusLook> = {
  CURRENT: { mark: 'done' },
  STALE: { mark: 'attention' },
  INVALIDATED: { mark: 'attention' },
}

// 공고 요건 검수: 운영자가 볼 차례면 시계, 쓰기로 했으면 체크, 뺐으면 가로줄
const REVIEW: Record<string, StatusLook> = {
  PENDING: { mark: 'waiting' },
  APPROVED: { mark: 'done' },
  EDITED: { mark: 'done' },
  EXCLUDED: { mark: 'stopped' },
}

/** 모르는 값이 오면 fallback 모양을 쓴다. 글자 쪽(shareStatusOf·statusOf)이 모르는 값을 읽는 방식과 맞춘다. */
const lookIn =
  (table: Record<string, StatusLook>, fallback: StatusLook = UNKNOWN) =>
  (value: string | null | undefined): StatusLook =>
    (value && Object.hasOwn(table, value) && table[value]) || fallback

export const experimentLook = lookIn(EXPERIMENT)
export const applicationLook = lookIn(APPLICATION)
export const shareLook = lookIn(SHARE, SHARE.OPEN)
export const reviewLook = lookIn(REVIEW)
export const analysisLook = lookIn(ANALYSIS, ANALYSIS.CURRENT)
