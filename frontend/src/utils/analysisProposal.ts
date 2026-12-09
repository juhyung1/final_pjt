import type { AnalysisScore } from '@/types/analysis'

/**
 * S-10 "AI 제안 받기 →"가 S-12 로 넘길 직무 id. S-12 는 직무 없이는 AI 제안을 받을 수 없다(JOB_ROLE_REQUIRED).
 * 근거 패널로 보던 직무가 있으면 그 직무, 없으면 "다음 후보"(둘 다 높음) 중 점수 합이 가장 큰 직무,
 * 그것도 없으면 4분면에 찍힌 직무 중 해 본 정도·다시 하고 싶은 정도 합이 가장 큰 직무를 고른다. 아무것도 없으면 null.
 */
export function proposalRoleId(scores: AnalysisScore[], selectedId: number | null): number | null {
  if (selectedId !== null && scores.some((s) => s.jobRoleId === selectedId)) return selectedId
  const total = (s: AnalysisScore) => (s.experienceScore ?? 0) + (s.preferenceScore ?? 0)
  const best = (list: AnalysisScore[]) =>
    list.reduce<AnalysisScore | null>(
      (top, s) => (top === null || total(s) > total(top) ? s : top),
      null,
    )
  const plotted = scores.filter((s) => s.plottable)
  const next = plotted.filter((s) => s.quadrant === 'NEXT_CANDIDATE')
  return (best(next) ?? best(plotted) ?? best(scores))?.jobRoleId ?? null
}
