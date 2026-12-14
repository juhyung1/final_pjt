/**
 * 인쇄 용지 규칙(@page)은 CSS 파일에 두면 다른 화면을 인쇄할 때도 남는다. 그래서 직무 희망 카드(S-28)가
 * 열려 있는 동안만 <style> 을 붙이고 화면을 떠나면 뗀다.
 * 여백을 0 으로 두는 이유: 브라우저가 쪽 가장자리에 그리는 머리글·바닥글(날짜·탭 제목·주소·쪽수)은
 * 페이지 CSS 로 모양을 바꿀 수 없고, 여백이 0 이면 들어갈 자리가 없어 나오지 않는다. 안쪽 여백은 화면이 직접 준다.
 */
export const PRINT_PAGE_CSS = [
  '@page { size: A4; margin: 0; }',
  // 바깥 레이아웃(AppLayout <main>)의 위·아래 여백(pt-9 pb-14 = 92px)은 인쇄 높이 예산에 들어가지 않게 뺀다.
  // 쪽 높이를 카드가 100vh 로 맞추므로 여기서 더 남기면 한 쪽을 넘는다. 좌우 여백은 그대로 둔다.
  '@media print { #main { padding-block: 0; } }',
].join('\n')

const STYLE_ID = 'print-page-a4'

/** @page 규칙을 붙인다. 이미 붙어 있으면 그대로 둔다. */
export function applyPrintPage(doc: Document = document): void {
  if (doc.getElementById(STYLE_ID)) return
  const style = doc.createElement('style')
  style.id = STYLE_ID
  style.textContent = PRINT_PAGE_CSS
  doc.head.appendChild(style)
}

/** applyPrintPage 로 붙인 규칙을 뗀다. */
export function removePrintPage(doc: Document = document): void {
  doc.getElementById(STYLE_ID)?.remove()
}
