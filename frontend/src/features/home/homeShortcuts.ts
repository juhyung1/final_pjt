import type { RouteLocationRaw } from 'vue-router'
import type { IconName } from '@/utils/icons'

export interface Shortcut {
  title: string
  text: string
  icon: IconName
  to: RouteLocationRaw
}

// 홈 바로가기 8칸: 2열(4줄)·md 4열(2줄)·lg 4열(2줄)로 줄이 딱 떨어진다. 상단 메뉴는 늘리지 않고 여기서 찾게 한다.
export function buildShortcuts(matchedCount: number): Shortcut[] {
  return [
    {
      title: '경험 기록',
      text: '오늘 한 일 남기기',
      icon: 'pencil',
      to: { name: 'ExperienceNew' },
    },
    { title: '직무 분석', text: '나와 가까운 직무 보기', icon: 'chart', to: { name: 'Analysis' } },
    {
      title: '실험실',
      text: '직무 실험 해보기 · PC',
      icon: 'flask',
      to: { name: 'ExperimentList' },
    },
    {
      title: '채용 공고',
      text: matchedCount > 0 ? `맞춤 공고 ${matchedCount}건 새로 도착` : '나에게 맞는 공고 찾기',
      icon: 'briefcase',
      to: { name: 'PostingList' },
    },
    {
      title: '지원 관리',
      text: '지원 상태와 마감 일정',
      icon: 'calendar',
      to: { name: 'Schedules' },
    },
    {
      title: '진행 기록',
      text: '또 하고 싶었던 일 보기',
      icon: 'activity',
      to: { name: 'AnalysisProgress' },
    },
    { title: '내 팀', text: '팀원과 함께 보기', icon: 'team', to: { name: 'Team' } },
    {
      title: '챌린지',
      text: '함께 도전하고 체크아웃',
      icon: 'star',
      to: { name: 'ChallengeList' },
    },
  ]
}
