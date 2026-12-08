interface KeyLike {
  key: string
  ctrlKey: boolean
  metaKey: boolean
  isComposing?: boolean
  keyCode?: number
}

/** 한글 같은 조합 입력 중인지. 조합 중 Enter 는 글자 확정이라 단축키로 쓰지 않는다(keyCode 229 는 옛 브라우저용). */
export function isImeComposing(event: Pick<KeyLike, 'isComposing' | 'keyCode'>): boolean {
  return event.isComposing === true || event.keyCode === 229
}

/** Ctrl+Enter(Windows·Linux) 또는 Cmd+Enter(Mac). 조합 입력 중에는 false. */
export function isSubmitShortcut(event: KeyLike): boolean {
  return event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !isImeComposing(event)
}

/** 조합 입력 중이 아닌 Esc. */
export function isEscape(event: KeyLike): boolean {
  return event.key === 'Escape' && !isImeComposing(event)
}
