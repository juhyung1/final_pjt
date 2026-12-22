/** 진행 기록(WF28) 탭. activity: 날짜별로 남긴 경험 기록 수, preference: 날짜별 체크아웃의 "또 하고 싶음" 평균. */
export type ProgressTab = 'activity' | 'preference'

/** 그래프의 막대 하나. 날짜(YYYY-MM-DD)마다 하나다. */
export interface ProgressPoint {
  date: string
  label: string // "12월 4일"
  value: number // 막대 높이: activity 는 그 날 남긴 기록 수, preference 는 그 날 "또 하고 싶음" 평균(1~5)
  count: number // 그 날 새로 생긴 기록 수(activity) 또는 체크아웃 수(preference)
}

export interface PlotPoint extends ProgressPoint {
  x: number
  y: number
}

/** 체크아웃 점수 계산에 쓰는 최소 모양. */
export interface ScoredCheckin {
  doneDate: string
  retryIntent: number | null
}
