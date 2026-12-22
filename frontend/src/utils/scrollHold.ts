/** 스크롤 자리를 지키는 데 필요한 높이를 잴 때 쓰는 값(px) */
export interface HoldMeasure {
  scrollY: number
  viewportHeight: number
  /** 문서 전체 높이 */
  documentHeight: number
  /** 내용이 바뀌는 상자의 높이 */
  boxHeight: number
}

/** 지금 스크롤 자리가 그대로 남으려면 상자가 적어도 얼마나 높아야 하는지. 맨 위에 있으면 지킬 자리가 없어 0이다. */
export function heldHeight(measure: HoldMeasure): number {
  if (measure.scrollY <= 0) return 0
  const outside = measure.documentHeight - measure.boxHeight
  return Math.max(0, Math.ceil(measure.scrollY + measure.viewportHeight - outside))
}
