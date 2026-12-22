// 한 번에 하나만 펼치는 메뉴. 마우스는 올리면, 터치·펜·키보드는 누르면 펼친다. 열지 말지의 규칙은 utils/hoverAccordion.ts 에 있다.
import { onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'
import { hoverDelay, isInside, openAfterClick, type Point } from '@/utils/hoverAccordion'

/** list 는 분류 목록 요소, isLocked 가 참인 동안은 모두 접어 두고 열지 않는다(둘러보기가 대상 위치를 짚는 동안). */
export function useHoverAccordion(list: Ref<HTMLElement | null>, isLocked: () => boolean) {
  const openIndex = ref<number | null>(null)
  // hover 로 열고 아직 누르지 않은 분류
  let hoverOpened: number | null = null
  let last: Point | null = null
  let pending: { index: number; timer: number } | null = null

  function cancel() {
    if (pending) window.clearTimeout(pending.timer)
    pending = null
  }

  // 분류 버튼의 처리기보다 늦게(문서에서) 기록해서, 버튼 처리기는 직전 위치를 읽는다.
  function track(event: PointerEvent) {
    if (event.pointerType === 'mouse') last = { x: event.clientX, y: event.clientY }
  }

  function hover(index: number, event: PointerEvent) {
    if (event.pointerType !== 'mouse' || isLocked() || pending?.index === index) return
    const button = event.currentTarget
    if (!(button instanceof HTMLElement) || !list.value) return
    const delay = hoverDelay({
      previous: last,
      point: { x: event.clientX, y: event.clientY },
      button: button.getBoundingClientRect(),
      list: list.value.getBoundingClientRect(),
      openIndex: openIndex.value,
      index,
    })
    if (delay === null) return
    cancel()
    const timer = window.setTimeout(() => {
      pending = null
      // 기다리는 동안 버튼이 밀려 포인터 밑에서 벗어났으면 열지 않는다.
      if (!last || !isInside(last, button.getBoundingClientRect())) return
      openIndex.value = index
      hoverOpened = index
    }, delay)
    pending = { index, timer }
  }

  function leave(index: number) {
    if (pending?.index === index) cancel()
  }

  // 손가락·펜으로 누를 때는 "방금 마우스로 연 분류"를 따지지 않고 그대로 접고 편다.
  function press(event: PointerEvent) {
    if (event.pointerType !== 'mouse') hoverOpened = null
  }

  function click(index: number, event: MouseEvent) {
    cancel()
    if (isLocked()) return
    // 키보드(Enter·Space)로 누르면 detail 이 0 이다.
    const byKeyboard = event.detail === 0
    openIndex.value = openAfterClick({
      openIndex: openIndex.value,
      index,
      hoverOpened: byKeyboard ? null : hoverOpened,
    })
    hoverOpened = null
  }

  watch(isLocked, (locked) => {
    if (!locked) return
    cancel()
    openIndex.value = null
  })
  onMounted(() => document.addEventListener('pointermove', track))
  onBeforeUnmount(() => {
    cancel()
    document.removeEventListener('pointermove', track)
  })

  return { openIndex, hover, leave, press, click }
}
