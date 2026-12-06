import { onBeforeUnmount, watch, type Ref } from 'vue'

/**
 * 떠 있는 패널(드롭다운·알림·챗봇)을 바깥 클릭이나 Esc 로 닫는다. 열려 있는 동안에만 문서에 이벤트를 단다.
 * root 안쪽 클릭은 닫지 않는다. Esc 를 눌러 닫으면 onEscape 로 알려 줘서 호출한 쪽이 포커스를 되돌릴 수 있다.
 */
export function useDismissible(
  open: Ref<boolean>,
  root: Ref<HTMLElement | null>,
  close: () => void,
  onEscape?: () => void,
) {
  function onPointerDown(event: Event) {
    if (event.target instanceof Node && root.value && !root.value.contains(event.target)) close()
  }
  function onKeydown(event: KeyboardEvent) {
    if (event.key !== 'Escape') return
    close()
    onEscape?.()
  }
  function detach() {
    document.removeEventListener('pointerdown', onPointerDown)
    document.removeEventListener('keydown', onKeydown)
  }

  watch(open, (isOpen) => {
    detach()
    if (!isOpen) return
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeydown)
  })
  onBeforeUnmount(detach)
}
