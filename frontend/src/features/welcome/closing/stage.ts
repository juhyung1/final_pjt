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

/** 카드 기준선(at 기본값). 관찰 경계와 도달 판정이 같은 선을 쓰도록 한곳에 둔다. */
export const REVEAL_LINE = 0.86

/**
 * IntersectionObserver rootMargin 의 % 는 root 너비 기준으로 풀릴 수 있어(세로 화면에서 경계가 어긋남),
 * 뷰포트 높이로 계산한 px 값을 쓴다. 아래쪽을 (1 - 기준선) * vh 만큼 잘라 reachedStage 의 기준선과 맞춘다.
 */
export function revealRootMargin(vh: number, line: number = REVEAL_LINE): string {
  return `0px 0px -${Math.round(vh * (1 - line))}px 0px`
}
