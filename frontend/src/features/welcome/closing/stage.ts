// 서비스 미리보기 카드가 "어디까지 보일지"를 정하는 순수 함수. DOM 없이 테스트할 수 있게 따로 뒀다.
// 핵심 규칙: 지금 화면 위치만으로 정한다. 이전에 어디까지 봤는지는 기억하지 않으므로, 스크롤을 올려 카드가 기준선 아래로
// 내려가면 단계가 줄어 카드가 다시 사라지고, 내리면 다시 나온다(예전에는 최댓값을 보존해 한 번 나오면 남는 버그가 있었다).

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

/** n번째(1부터) 요소를 보여 줄지. */
export function isRevealed(stage: number, n: number): boolean {
  return stage >= n
}
