import type { Experiment } from '@/types/experiment'

/**
 * S-13 실험 목록 행의 보조 한 줄(Figma). 상태마다 붙는 안내가 다르다.
 *   계획   "45분 · 통과하는 테스트 5개 · 계획에서만 수정 가능"
 *   진행 중 "60분 · 동작하는 API 1개 · 회고를 저장하면 완료"
 *   완료   "회고 저장 완료 · 완료한 회고는 수정할 수 없어요"
 *   중단   "중단 이유: 시간이 부족했어요 · 다시 시작할 수 없어요"
 * 값이 없는 조각은 뺀다.
 */
export function experimentSummary(
  item: Pick<Experiment, 'status' | 'budgetMinutes' | 'expectedOutput' | 'stopReason'>,
): string {
  const minutes = item.budgetMinutes ? `${item.budgetMinutes}분` : ''
  switch (item.status) {
    case 'PLANNED':
      return [minutes, item.expectedOutput, '계획 중일 때만 수정할 수 있어요'].filter(Boolean).join(' · ')
    case 'IN_PROGRESS':
      return [minutes, item.expectedOutput, '회고를 저장하면 완료돼요'].filter(Boolean).join(' · ')
    case 'COMPLETED':
      return '회고 저장 완료 · 완료한 회고는 수정할 수 없어요'
    case 'STOPPED':
      return [item.stopReason ? `중단 이유: ${item.stopReason}` : '', '다시 시작할 수 없어요']
        .filter(Boolean)
        .join(' · ')
    default:
      return [minutes, item.expectedOutput].filter(Boolean).join(' · ')
  }
}
