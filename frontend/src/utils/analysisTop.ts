import type { AnalysisScore } from '@/types/analysis'

/**
 * 4분면에서 크게 강조할 추천 직무. 두 값이 모두 높은 칸(NEXT_CANDIDATE)에 찍힌 직무 중 두 점수의 합이 가장 큰 하나다.
 * 합이 같으면 앞에 있는 직무를 고른다. 그런 직무가 없으면 null(아무것도 강조하지 않는다).
 */
export function topRoleId(scores: AnalysisScore[]): number | null {
  let best: AnalysisScore | null = null
  let bestSum = -1
  for (const s of scores) {
    if (!s.plottable || s.quadrant !== 'NEXT_CANDIDATE') continue
    const sum = (s.experienceScore ?? 0) + (s.preferenceScore ?? 0)
    if (sum > bestSum) {
      best = s
      bestSum = sum
    }
  }
  return best?.jobRoleId ?? null
}
