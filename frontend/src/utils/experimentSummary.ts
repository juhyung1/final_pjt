import type { Experiment } from '@/types/experiment'
import { formatMonthDay } from './formatDate.ts'

/**
 * S-13 실험 목록 행의 보조 한 줄. 상태마다 필요한 사실만 적고, 수정·재시작 안내는 상세 화면에서 한다.
 *   계획·진행 중 "60분 · 결과물: 동작하는 API 1개"
 *   완료         "12/10 회고 작성"
 *   중단         "이유: 시간이 부족했어요"
 * 값이 없는 조각은 뺀다(모두 없으면 빈 글자).
 */
export function experimentSummary(
  item: Pick<
    Experiment,
    'status' | 'budgetMinutes' | 'expectedOutput' | 'stopReason' | 'retrospective'
  >,
): string {
  if (item.status === 'COMPLETED') {
    const savedAt = item.retrospective?.createdAt
    return savedAt ? `${formatMonthDay(savedAt.slice(0, 10))} 회고 작성` : '회고 작성'
  }
  if (item.status === 'STOPPED') return item.stopReason ? `이유: ${item.stopReason}` : ''
  return [
    item.budgetMinutes ? `${item.budgetMinutes}분` : '',
    item.expectedOutput ? `결과물: ${item.expectedOutput}` : '',
  ]
    .filter(Boolean)
    .join(' · ')
}
