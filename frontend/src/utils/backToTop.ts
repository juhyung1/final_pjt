/** 이만큼(px) 넘게 내려오면 "맨 위로" 버튼을 보인다. 짧은 목록에서도 뜨게 화면 높이와 상관없이 정한다. */
export const BACK_TO_TOP_MIN_PX = 200

export function shouldShowBackToTop(scrollY: number): boolean {
  return scrollY > BACK_TO_TOP_MIN_PX
}
