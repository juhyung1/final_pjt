/**
 * 지금 보고 있는 화면의 메뉴를 다시 눌렀으면 맨 위로 올린다. 주소가 같으면 라우터가 이동하지 않아 여기서 올린다.
 * 다른 화면으로 가는 이동은 router/scrollBehavior.ts 가 맨 위에서 시작한다.
 */
export function scrollTopIfSamePage(to: string, currentPath: string) {
  if (to.split(/[?#]/)[0] === currentPath) window.scrollTo({ top: 0 })
}
