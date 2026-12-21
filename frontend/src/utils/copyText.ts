/** 글자를 클립보드에 복사한다. navigator.clipboard 를 먼저 쓰고(https·사용자 클릭 필요), 안 되면 숨은 textarea + execCommand 로 한 번 더 시도한다. */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // 권한이 없거나 http 환경이면 아래 대체 방법으로 간다
  }
  return copyWithSelection(text)
}

function copyWithSelection(text: string): boolean {
  if (typeof document === 'undefined') return false
  const area = document.createElement('textarea')
  area.value = text
  area.setAttribute('readonly', '')
  area.setAttribute('aria-hidden', 'true')
  area.style.position = 'fixed'
  area.style.top = '0'
  area.style.opacity = '0'
  document.body.appendChild(area)
  area.select()
  try {
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    area.remove()
  }
}

export interface CopyAfterFetchResult {
  /** 클립보드에 실제로 넣었는지. false 면 text 를 들고 있다가 사용자가 한 번 더 눌러 복사하게 한다. */
  copied: boolean
  /** 받아 온 글자(화면에 보이지 않게만 다루고, 두 번째 눌림에서 copyText 로 쓴다). */
  text: string
}

/**
 * 네트워크로 글자를 받아 오는 동안에도 클릭 직후에 클립보드 쓰기를 시작한다(Safari 는 await 뒤에는 사용자 클릭으로 안 쳐서 막는다).
 * 반드시 클릭 핸들러 안에서, 다른 await 보다 먼저 호출한다. ClipboardItem 을 쓸 수 있으면 글자 약속을 그대로 넘기고,
 * 못 쓰거나 실패하면 글자를 받은 뒤 copyText 로 한 번 더 시도한다. 둘 다 안 되면 copied=false 와 글자를 돌려준다.
 * 글자를 받는 약속이 실패하면 그 오류를 그대로 던진다(복사 실패와 구분하려고).
 */
export async function copyAfterFetch(getText: Promise<string>): Promise<CopyAfterFetchResult> {
  // 아래에서 await 하기 전에 거부돼도 처리 안 된 거부로 남지 않게 한다
  getText.catch(() => {})
  let written = false
  const clipboard = typeof navigator !== 'undefined' ? navigator.clipboard : undefined
  const Item = (globalThis as { ClipboardItem?: typeof ClipboardItem }).ClipboardItem
  if (clipboard && typeof clipboard.write === 'function' && typeof Item === 'function') {
    try {
      const blob = getText.then((text) => new Blob([text], { type: 'text/plain' }))
      await clipboard.write([new Item({ 'text/plain': blob })])
      written = true
    } catch {
      // 지원하지 않거나 막혔다: 글자를 받은 뒤 일반 방법으로 간다
    }
  }
  const text = await getText
  if (written) return { copied: true, text }
  return { copied: await copyText(text), text }
}
