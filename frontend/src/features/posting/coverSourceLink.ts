// S-32 "공고 원문 보기" 링크용 주소 검사. 자소서 문항은 API 가 주지 않아 공고 원문 페이지에서 복사해 와야 한다.
// 주소가 http(s) 일 때만 돌려주고, 비었거나 javascript: 같은 다른 방식이면 null 이라 화면이 링크를 숨긴다.
export function coverSourceLink(url: string | null | undefined): string | null {
  const text = url?.trim()
  if (!text) return null
  try {
    const { protocol } = new URL(text)
    return protocol === 'http:' || protocol === 'https:' ? text : null
  } catch {
    return null
  }
}
