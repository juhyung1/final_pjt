// 마지막 구간의 "어디까지 보여 줄까"를 정하는 순수 함수. DOM 없이 테스트할 수 있게 따로 뒀다.
// 핵심 규칙: 도달한 가장 먼 단계까지는 항상 "표시 완료"로 본다. 스크롤을 한 번에 멀리 점프해도
// 그 앞 문장이 숨어 있지 않고, 위로 되돌려도 한 번 나온 문구는 사라지지 않는다.

export interface RevealTarget {
  /** 요소 윗변의 뷰포트 기준 y(getBoundingClientRect().top) */
  top: number
  /** 뷰포트 높이 대비 위치(0~1). 윗변이 이 선 위로 올라오면 "도달"로 본다. */
  at: number
}

/** 도달한 단계 수(= 가장 먼 도달 요소의 순번 + 1). 목록은 화면에 나오는 순서대로 준다. */
export function reachedStage(targets: RevealTarget[], vh: number): number {
  let reached = 0
  targets.forEach((target, index) => {
    if (target.top <= vh * target.at) reached = index + 1
  })
  return reached
}

/** 이전 단계와 새로 도달한 단계 중 큰 값. 줄어들지 않는다(최댓값 보존). */
export function advanceStage(previous: number, reached: number): number {
  return Math.max(previous, reached)
}

/** n번째(1부터) 요소를 보여 줄지. */
export function isRevealed(stage: number, n: number): boolean {
  return stage >= n
}
