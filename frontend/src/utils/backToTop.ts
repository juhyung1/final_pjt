/** 한 화면 높이보다 더 내려왔을 때 "맨 위로" 버튼을 보인다. */
export function shouldShowBackToTop(scrollY: number, viewportHeight: number): boolean {
  return viewportHeight > 0 && scrollY > viewportHeight
}
