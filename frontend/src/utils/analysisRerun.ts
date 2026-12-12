import {
  PERIOD_PRESETS,
  defaultPeriod,
  periodDays,
  todayText,
  validatePeriod,
} from '../api/analysisPeriod.ts'
import type { AnalysisPeriod, AnalysisScore } from '@/types/analysis'

/** 4분면 비었을 때 "다시 분석"으로 권하는 기간(일). */
export const WIDE_PERIOD_DAYS = Math.max(...PERIOD_PRESETS)

/**
 * "다시 분석"이 처음 쓸 기간. 직전 분석의 기간을 그대로 쓰고, 그 기간이 지금 규칙으로 쓸 수 없을 때만 기본값(최근 14일)을 쓴다.
 * 기본값으로 되돌리면 시연처럼 기간이 길던 분석이 다시 분석 한 번에 비어 버린다.
 */
export function rerunPeriod(
  last: AnalysisPeriod | null | undefined,
  today: string = todayText(),
): AnalysisPeriod {
  if (last && last.periodStart && last.periodEnd) {
    const period = { periodStart: last.periodStart, periodEnd: last.periodEnd }
    if (validatePeriod(period, today) === '') return period
  }
  return defaultPeriod()
}

/** "2026-11-28 ~ 2026-12-11 기간으로 다시 분석해요" 한 줄. 기간이 비어 있으면 빈 문자열. */
export function periodNote(period: AnalysisPeriod): string {
  if (!period.periodStart || !period.periodEnd) return ''
  return `${period.periodStart} ~ ${period.periodEnd} 기간으로 다시 분석해요`
}

/** 4분면에 찍을 수 있는 직무가 하나도 없는가. 점수 줄이 아예 없을 때는 false(다른 안내가 있다). */
export function hasNoPlottable(scores: AnalysisScore[]): boolean {
  return scores.length > 0 && scores.every((s) => !s.plottable)
}

/** 지금 기간이 이미 "오늘까지 최근 30일 이상"이면 넓혀 볼 여지가 없다. */
export function canWiden(period: AnalysisPeriod, today: string = todayText()): boolean {
  const days = periodDays(period.periodStart, period.periodEnd)
  return !(period.periodEnd === today && days !== null && days >= WIDE_PERIOD_DAYS)
}
