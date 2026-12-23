/**
 * 화면의 한 요소만 PNG 파일로 내려받는다. 라이브러리(html-to-image)는 누를 때만 받는다.
 * 요소를 복제해 SVG 안에 넣고 캔버스에 그리는 방식이라, 쓰인 웹폰트도 파일째 그림 안에 넣는다(한글 글꼴이 그대로 나온다).
 * pixelRatio 2: 화면보다 두 배 촘촘하게 그려 확대해도 글자가 흐리지 않다.
 */
export async function saveElementAsPng(element: HTMLElement, fileName: string): Promise<void> {
  const [{ toBlob }] = await Promise.all([import('html-to-image'), document.fonts.ready])
  const blob = await toBlob(element, { pixelRatio: 2 })
  if (!blob) throw new Error('그림을 만들지 못했어요')
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  // 바로 지우면 일부 브라우저가 내려받기를 시작하기 전에 주소가 사라진다
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
