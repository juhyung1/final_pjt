// 분석 화면 안에서만 쓰는 화면용 타입(역할 희망 카드 S-28).
import type { AnalysisScore } from '@/types/analysis'
import type { Experiment } from '@/types/experiment'

/** 카드에 넣을 직무 선택지. 두 축이 모두 미확인인 직무는 카드에 쓸 값이 없어 고를 수 없다(selectable=false). */
export interface RoleOption extends AnalysisScore {
  selectable: boolean
}

/** 완료한 실험. completedAt 은 회고 저장 시각 전체(정렬용), completedDate 는 날짜만(보여 주기용). */
export interface CompletedExperiment extends Experiment {
  completedAt: string
  completedDate: string
}

/** 실험 고르기: 'auto'(고른 직무의 최근 완료 실험) | null(실험 없이) | 실험 id */
export type ExperimentChoice = 'auto' | number | null
