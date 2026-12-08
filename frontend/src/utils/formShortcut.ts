import { isSubmitShortcut } from './keyboard.ts'

/**
 * 입력칸의 keydown 에 달아 Ctrl+Enter / Cmd+Enter 로 가장 가까운 <form> 을 제출한다(requestSubmit 은 submit 이벤트와
 * 브라우저 검증을 그대로 거친다). 한글 조합 입력 중에는 아무것도 하지 않는다. 폼 밖의 입력칸은 onSubmit 을 주면 그것을 부른다.
 */
export function submitOnShortcut(event: KeyboardEvent, onSubmit?: () => void): void {
  if (!isSubmitShortcut(event)) return
  event.preventDefault()
  const form = event.target instanceof HTMLElement ? event.target.closest('form') : null
  if (form) form.requestSubmit()
  else onSubmit?.()
}
