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
    focusableItems(dialog).find((el) => !el.closest('[data-modal-close]')) ??
    dialog
  )
}

/**
 * 모달 안에서 지금 Tab 으로 갈 수 있는 요소. 숨긴 칸은 뺀다: inert 안의 요소와 화면에 그려지지 않은 요소(display:none 등).
 * BaseModal 이 "작성 중인 내용이 있어요"를 물을 때 원래 내용은 v-show 로 숨긴 채 DOM 에 남는다. 그 칸이 후보에 남으면
 * 마지막 요소가 숨은 버튼이 되어 "닫기"에서 Tab 이 모달 밖으로 나가고, Shift+Tab 은 숨은 칸으로 가려다 초점이 멈췄다(Codex 리뷰 #753).
 */
export function focusableItems(dialog: HTMLElement): HTMLElement[] {
  return [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (el) => !el.closest('[inert]') && el.getClientRects().length > 0,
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
        // 초점만 돌려주고 스크롤은 두어야 한다. 누른 버튼으로 초점이 옮겨지지 않으면(코드로 누른 경우 등)
        // 열기 전 초점이 화면 맨 위 제목에 남아 있어, 창을 닫을 때 화면이 맨 위로 튄다.
        if (lastFocused instanceof HTMLElement) lastFocused.focus({ preventScroll: true })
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
    const items = focusableItems(dialogRef.value)
    const first = items[0]
    const last = items[items.length - 1]
    const active = document.activeElement
    if (!first || !last) {
      e.preventDefault()
      dialogRef.value.focus()
    } else if (!items.some((el) => el === active)) {
      // 초점이 후보 밖(모달 틀 자체 등)에 있으면 브라우저에 맡기지 않고 안쪽 처음·끝으로 보낸다. 맡기면 Shift+Tab 이 모달 밖으로 나간다.
      e.preventDefault()
      ;(e.shiftKey ? last : first).focus()
    } else if (e.shiftKey && active === first) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && active === last) {
      e.preventDefault()
      first.focus()
    }
  }

  return { onKeydown }
}
