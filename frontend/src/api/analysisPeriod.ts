// 분석 기간 규칙(바로 고르기·검사·기본값). 화면과 테스트가 http 없이 쓰도록 analyses.ts 에서 떼어 냈고, analyses.ts 가 다시 내보낸다.
import type { AnalysisPeriod } from '../types/analysis'

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

function formatLocalDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

// 분석 기간 바로 고르기(일). 기본은 14일이다(2026-12-02 결정, 화면 설계서 확인 필요 9번).
export const PERIOD_PRESETS = [7, 14, 30]
export const DEFAULT_PERIOD_DAYS = 14
// 백엔드 AnalysisService.MAX_PERIOD_DAYS 와 같다.
export const MAX_PERIOD_DAYS = 366

/** 오늘 날짜 문자열(YYYY-MM-DD, 브라우저 로컬 날짜). */
export function todayText(today: Date = new Date()): string {
  return formatLocalDate(today)
}

/** 'YYYY-MM-DD' 두 날짜 사이의 날 수(양 끝 포함). 형식이 틀리면 null. */
export function periodDays(
  periodStart: string | null | undefined,
  periodEnd: string | null | undefined,
): number | null {
  const toDay = (text: unknown): number | null => {
    if (typeof text !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return null
    const [y, m, d] = text.split('-').map(Number)
    return Date.UTC(y, m - 1, d) / 86400000
  }
  const start = toDay(periodStart)
  const end = toDay(periodEnd)
  return start === null || end === null ? null : end - start + 1
}

/** 분석 기간을 서버 규칙(시작 ≤ 종료, 종료 ≤ 오늘, 최대 366일)대로 검사한다. 문제가 없으면 빈 문자열. */
export function validatePeriod(
  { periodStart, periodEnd }: AnalysisPeriod,
  today: string = todayText(),
): string {
  const days = periodDays(periodStart, periodEnd)
  if (days === null) return '시작일과 종료일을 모두 골라 주세요.'
  if (days < 1) return '시작일이 종료일보다 늦어요.'
  if (periodEnd > today) return `종료일은 오늘(${today})까지만 고를 수 있어요.`
  if (days > MAX_PERIOD_DAYS) return `기간은 최대 ${MAX_PERIOD_DAYS}일이에요.`
  return ''
}

/** 분석 기간: 오늘까지 최근 days 일(오늘 포함). 날짜는 브라우저의 로컬 날짜 기준이다. */
export function defaultPeriod(
  days: number = DEFAULT_PERIOD_DAYS,
  today: Date = new Date(),
): AnalysisPeriod {
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (days - 1))
  return { periodStart: formatLocalDate(start), periodEnd: formatLocalDate(today) }
}
