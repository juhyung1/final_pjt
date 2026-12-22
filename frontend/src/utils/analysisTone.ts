import type { QuadrantTone, StatusTone } from '@/types/analysis'
import type { ExperimentTone } from '@/types/experiment'

// 분석 화면의 색 이름(api/analyses.ts 의 tone)을 공통 칩(BaseChip)의 tone 으로 바꾼다.
// warning 은 Figma 토큰에서 "안내(notice)" 노란색, neutral 은 회색 칩이다. 초록은 짧은 성공 문구에만 쓰고 상태 칩에는 쓰지 않는다(12/22).
export type ChipTone = 'primary' | 'neutral' | 'dark' | 'notice' | 'danger'

const CHIP_TONES: Record<QuadrantTone | StatusTone | ExperimentTone, ChipTone> = {
  primary: 'primary',
  dark: 'dark',
  warning: 'notice',
  danger: 'danger',
  neutral: 'neutral',
}

export const chipToneOf = (tone: QuadrantTone | StatusTone | ExperimentTone): ChipTone =>
  CHIP_TONES[tone]
