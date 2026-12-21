import { nextTick, onBeforeUnmount, watch, type Ref } from 'vue'

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/**
 * 열릴 때 초점을 줄 요소. data-autofocus(확인창의 확인 버튼)가 먼저, 없으면 닫기(×)를 뺀 첫 요소(입력 모달의 첫 칸)다.
 * 처음 초점이 ×에 있으면 Enter 가 확인 대신 창을 닫는다(12/21 요청: 확인 버튼은 Enter 로도 눌리게).
 */
export function initialFocusTarget(dialog: HTMLElement): HTMLElement {
  return (
    dialog.querySelector<HTMLElement>('[data-autofocus]:not([disabled])') ??
    [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)].find(
      (el) => !el.closest('[data-modal-close]'),
    ) ??
    dialog
  )
}

/**
 * 모달 접근성(간이 포커스 트랩). 열릴 때 본문 스크롤을 막고 안쪽으로 포커스를 옮기며(initialFocusTarget),
 * Esc 로 닫고 Tab 이 모달 밖으로 나가지 않게 한다. 닫히면 원래 요소로 포커스를 돌려 준다.
 * 반환한 onKeydown 을 모달 바깥 요소의 keydown 에 연결한다.
 */
export function useModalFocus(
  open: Ref<boolean>,
  dialogRef: Ref<HTMLElement | null>,
  close: () => void,
) {
  let lastFocused: Element | null = null
  let wasOpen = false

  // immediate: 처음부터 열린 채 마운트되는 모달(홈의 온보딩)도 포커스 이동·스크롤 잠금이 되게 한다.
  watch(
    open,
    async (isOpen) => {
      if (isOpen) {
        wasOpen = true
        lastFocused = document.activeElement
        document.body.style.overflow = 'hidden'
        await nextTick()
        const target = dialogRef.value ? initialFocusTarget(dialogRef.value) : null
        target?.focus()
      } else if (wasOpen) {
        // 한 번도 열린 적 없는 모달(처음부터 닫힌 채 마운트)은 다른 모달이 건 스크롤 잠금을 건드리지 않는다.
        wasOpen = false
        document.body.style.overflow = ''
        if (lastFocused instanceof HTMLElement) lastFocused.focus()
        lastFocused = null
      }
    },
    { immediate: true },
  )

  onBeforeUnmount(() => {
    if (open.value) document.body.style.overflow = ''
  })

  function onKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.stopPropagation()
      close()
      return
    }
    if (e.key !== 'Tab' || !dialogRef.value) return
    const items = [...dialogRef.value.querySelectorAll<HTMLElement>(FOCUSABLE)]
    const first = items[0]
    const last = items[items.length - 1]
    if (!first || !last) {
      e.preventDefault()
      dialogRef.value.focus()
    } else if (e.shiftKey && document.activeElement === first) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first.focus()
    }
  }

  return { onKeydown }
}
