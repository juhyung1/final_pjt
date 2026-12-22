/**
 * 분석 점수가 나오는 최소 기록 수. 서버(AnalysisCalculator.MIN_EXPERIENCES·MIN_PREFERENCE_DAYS)와 같은 값이다.
 * 4분면은 두 축이 모두 있을 때만 찍힌다: 해 본 정도(그 직무 핵심 역량이 달린 경험 2건 이상)와
 * 다시 하고 싶은 정도(그 직무로 체크아웃한 날 2일 이상).
 */
export const MIN_EXPERIENCES = 2
export const MIN_PREFERENCE_DAYS = 2

/** 체크아웃을 저장한 직후 "직무 분석 보기" 곁에 보여 주는 안내. */
export const ANALYSIS_NEEDS_HINT = `점수는 같은 직무의 경험 ${MIN_EXPERIENCES}건 이상, 체크아웃 ${MIN_PREFERENCE_DAYS}일 이상이 쌓이면 보여요.`
