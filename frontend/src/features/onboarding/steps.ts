import analysisIcon from '@/assets/onboarding/icon-analysis.svg'
import checkinIcon from '@/assets/onboarding/icon-checkin.svg'
import experimentIcon from '@/assets/onboarding/icon-experiment.svg'
import recordIcon from '@/assets/onboarding/icon-record.svg'

/** Figma S-33 온보딩 4단계(기록 → 체크인 → 분석 → 실험). 문구·그림은 프레임 4개 그대로다. */
export interface OnboardingStep {
  tag: string
  title: string
  description: string
  icon: string
}

export const ONBOARDING_STEPS: OnboardingStep[] = [
  {
    tag: '기록',
    title: '경험을 짧게 기록해요',
    description: '한 일과 느낀 점을 남기면 분석의 재료가 돼요.',
    icon: recordIcon,
  },
  {
    tag: '체크인',
    title: '작업할 때 마음을 체크인해요',
    description: '몇 가지 질문에 답하면 내가 좋아하는 일의 패턴이 보이기 시작해요.',
    icon: checkinIcon,
  },
  {
    tag: '분석',
    title: 'AI가 어울리는 직무를 분석해요',
    description: '기록과 체크인을 바탕으로 맞는 직무와 그 근거를 함께 보여 줘요.',
    icon: analysisIcon,
  },
  {
    tag: '실험',
    title: '작은 실험으로 직접 확인해요',
    description: '궁금한 직무의 일을 1~2주 짧게 해 보고 나와 맞는지 확인해요.',
    icon: experimentIcon,
  },
]
