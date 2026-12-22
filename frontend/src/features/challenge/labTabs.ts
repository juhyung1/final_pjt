// 실험실(/experiments)의 두 탭. 두 주소가 화면 하나(views/record/LabView.vue)를 같이 쓰고, 라우트 이름으로 아래 내용만 고른다.
export type LabTab = 'experiments' | 'challenges'

export interface LabTabInfo {
  value: LabTab
  /** 탭 라벨이자 화면 제목 */
  label: string
  routeName: 'ExperimentList' | 'ChallengeList'
  /** 제목 아래 설명. 탭마다 제목 자리 높이가 같게 좁은 화면에서도 한 줄인 길이로 둔다 */
  description: string
}

export const LAB_TABS: LabTabInfo[] = [
  {
    value: 'experiments',
    label: '내 실험',
    routeName: 'ExperimentList',
    description: '내가 수락한 실험을 상태별로 확인해요.',
  },
  {
    value: 'challenges',
    label: '챌린지',
    routeName: 'ChallengeList',
    description: '다른 사람과 같은 실험에 도전해 봐요.',
  },
]

/** 라우트 이름의 탭. 실험실 밖 라우트면 null */
export function labTabOf(routeName: unknown): LabTabInfo | null {
  return LAB_TABS.find((tab) => tab.routeName === routeName) ?? null
}
