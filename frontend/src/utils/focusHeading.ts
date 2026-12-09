/**
 * 화면이 바뀐 뒤 키보드·낭독기 사용자가 새 화면의 제목을 바로 듣도록 본문의 첫 h1 로 초점을 옮긴다.
 * 스크롤은 움직이지 않는다(preventScroll). h1 은 원래 초점을 받지 못해서 tabindex="-1" 을 달아 준다.
 * 이미 본문 안의 입력칸이나 열린 대화상자(BaseModal 은 body 로 옮겨 그려지므로 #main 밖이다) 안에 초점이 가 있으면
 * (화면이 스스로 포커스를 옮겼으면) 건드리지 않는다.
 */
export function focusPageHeading(root: ParentNode = document): boolean {
  const main = root.querySelector('#main')
  const active = document.activeElement
  if (active instanceof HTMLElement && active !== document.body) {
    if (main?.contains(active) || active.closest('[role="dialog"], [aria-modal="true"]')) return false
  }
  const heading = main?.querySelector<HTMLElement>('h1')
  if (!heading) return false
  if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1')
  heading.focus({ preventScroll: true })
  return true
}
