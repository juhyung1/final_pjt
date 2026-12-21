import type { AdminSummaryResult } from '@/types/admin'

/** 요약 일괄 생성 결과를 한 줄로. 대상이 없으면 할 일이 없다고 알린다. */
export function summaryResultText(result: AdminSummaryResult): string {
  if (result.requested === 0) return '요약이 필요한 공고가 없어요.'
  const base = `${result.requested}건 중 ${result.generated}건을 만들었어요.`
  return result.failed > 0 ? `${base} ${result.failed}건은 실패해서 건너뛰었어요. 다시 누르면 이어서 만들어요.` : base
}
