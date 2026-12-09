import { isSubmitShortcut } from './keyboard.ts'

interface SubmitControl {
  type?: string
  disabled?: boolean
}

/**
 * 폼의 제출 버튼이 있는데 전부 막혀 있으면(저장 중 loading·disabled) false. 단축키는 submitter 없는 requestSubmit 이라
 * 브라우저가 disabled 버튼을 막아 주지 않으므로 여기서 같은 조건으로 막는다. 제출 버튼이 아예 없는 폼은 그대로 제출한다.
 */
export function canSubmitWithShortcut(controls: Iterable<SubmitControl>): boolean {
  const submits = [...controls].filter((c) => c.type === 'submit')
  return submits.length === 0 || submits.some((c) => c.disabled !== true)
}

/**
 * 입력칸의 keydown 에 달아 Ctrl+Enter / Cmd+Enter 로 가장 가까운 <form> 을 제출한다(requestSubmit 은 submit 이벤트와
 * 브라우저 검증을 그대로 거친다). 한글 조합 입력 중에는 아무것도 하지 않는다. 제출 버튼이 막혀 있는 동안(저장 중)에도 제출하지 않는다.
 * 폼 밖의 입력칸은 onSubmit 을 주면 그것을 부른다.
 */
export function submitOnShortcut(event: KeyboardEvent, onSubmit?: () => void): void {
  if (!isSubmitShortcut(event)) return
  event.preventDefault()
  const form = event.target instanceof HTMLElement ? event.target.closest('form') : null
  if (form) {
    if (canSubmitWithShortcut(Array.from(form.elements) as SubmitControl[])) form.requestSubmit()
  } else onSubmit?.()
}
