import type { QuadrantTone, StatusTone } from '@/types/analysis'

// 분석 화면의 색 이름(api/analyses.ts 의 tone)을 공통 칩(BaseChip)의 tone 으로 바꾼다.
// warning 은 Figma 토큰에서 "안내(notice)" 노란색, neutral 은 회색 칩이다.
export type ChipTone = 'primary' | 'neutral' | 'success' | 'notice' | 'danger'

const CHIP_TONES: Record<QuadrantTone | StatusTone, ChipTone> = {
  primary: 'primary',
  success: 'success',
  warning: 'notice',
  danger: 'danger',
  neutral: 'neutral',
}

export const chipToneOf = (tone: QuadrantTone | StatusTone): ChipTone => CHIP_TONES[tone]
