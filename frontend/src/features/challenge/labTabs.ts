// 실험실(/experiments)의 두 탭. 두 주소가 화면 하나(views/record/LabView.vue)를 같이 쓰고, 라우트 이름으로 아래 내용만 고른다.
export type LabTab = 'experiments' | 'challenges'

export interface LabTabInfo {
  value: LabTab
  /** 탭 라벨이자 화면 제목 */
  label: string
  routeName: 'ExperimentList' | 'ChallengeList'
}

export const LAB_TABS: LabTabInfo[] = [
  {
    value: 'experiments',
    label: '내 실험',
    routeName: 'ExperimentList',
  },
  {
    value: 'challenges',
    label: '챌린지',
    routeName: 'ChallengeList',
  },
]

/** 라우트 이름의 탭. 실험실 밖 라우트면 null */
export function labTabOf(routeName: unknown): LabTabInfo | null {
  return LAB_TABS.find((tab) => tab.routeName === routeName) ?? null
}
