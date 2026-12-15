import type { RouteLocationRaw } from 'vue-router'

export interface HubCard {
  key: 'card' | 'compare' | 'shares' | 'progress'
  title: string
  text: string
  to: RouteLocationRaw
  /** 지금은 열 수 없을 때의 이유. 있으면 링크 대신 비활성 버튼과 안내 글로 보인다. */
  disabledReason: string | null
}

export const HUB_CARD_LOCKED_REASON = '분석을 한 번 마치면 만들 수 있어요'
export const HUB_COMPARE_HINT = '직무 두 개를 골라요'

/** 바로가기 카드 4개. 직무 희망 카드만 분석이 있어야 열린다. */
export function buildHubCards(hasAnalysis: boolean): HubCard[] {
  return [
    {
      key: 'card',
      title: '직무 희망 카드',
      text: '직무와 실험을 한 장으로 모아 보여 주기',
      to: { name: 'RoleCard' },
      disabledReason: hasAnalysis ? null : HUB_CARD_LOCKED_REASON,
    },
    {
      key: 'compare',
      title: '직무 비교',
      text: HUB_COMPARE_HINT,
      to: { name: 'JobList' },
      disabledReason: null,
    },
    {
      key: 'shares',
      title: '공유 관리',
      text: '내가 공유한 것 확인하고 거두기',
      to: { name: 'Shares' },
      disabledReason: null,
    },
    {
      key: 'progress',
      title: '분석 진행 기록',
      text: '하고 싶은 일의 변화 보기',
      to: { name: 'AnalysisProgress' },
      disabledReason: null,
    },
  ]
}

/** 최신 분석의 두 축 점수 한 줄. 값이 없으면 '미확인'. */
export function scoreLine(experience: number | null, preference: number | null): string {
  const text = (v: number | null) => (v === null ? '미확인' : `${Math.round(v)}점`)
  return `경험 ${text(experience)} · 하고 싶은 정도 ${text(preference)}`
}
