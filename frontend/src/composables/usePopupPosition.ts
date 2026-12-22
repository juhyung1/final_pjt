import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue'
import { popupPosition } from '@/utils/dateInput'

/** <dialog> 를 최상위 층에 열고 anchor 곁에 둔다. 최상위 층이라 모달의 스크롤 상자에 잘리지 않는다. */
export function usePopupPosition(dialog: Ref<HTMLDialogElement | null>, anchor: HTMLElement) {
  const position = ref({ top: '0px', left: '0px' })

  function place() {
    const el = dialog.value
    if (!el) return
    const { top, left } = popupPosition(
      anchor.getBoundingClientRect(),
      { width: el.offsetWidth, height: el.offsetHeight },
      { width: document.documentElement.clientWidth, height: window.innerHeight },
    )
    position.value = { top: `${top}px`, left: `${left}px` }
  }

  // 창 크기가 바뀌면(글꼴이 늦게 적용되는 때 등) 다시 둔다.
  const resizeObserver = new ResizeObserver(place)

  onMounted(() => {
    dialog.value?.showModal()
    place()
    if (dialog.value) resizeObserver.observe(dialog.value)
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
  })
  onBeforeUnmount(() => {
    resizeObserver.disconnect()
    window.removeEventListener('resize', place)
    window.removeEventListener('scroll', place, true)
  })

  return { position }
}
