import { computed, ref } from 'vue'
import { DEG_PER_PX, nearestTurn, snapTurn, wrapIndex } from '../utils/cylinder'

// 실린더 캐러셀 조작: 끌기, 이전·다음, 카드 누르기, 방향키. 페이지 스크롤(휠·세로 밀기)은 건드리지 않는다.

/** 이보다 적게 움직이면 끌기가 아니라 누르기로 본다(px) */
const DRAG_START_PX = 6

export function useCylinder(count: number) {
  const turn = ref(0)
  const dragX = ref(0)
  const isDragging = ref(false)
  const angle = computed(() => -turn.value * (360 / count) + dragX.value * DEG_PER_PX)
  const current = computed(() => wrapIndex(turn.value, count))

  let pointerId: number | null = null
  let startX = 0
  let hasDragged = false

  const next = () => (turn.value += 1)
  const prev = () => (turn.value -= 1)
  const go = (index: number) => (turn.value = nearestTurn(turn.value, index, count))

  function release() {
    pointerId = null
    dragX.value = 0
    isDragging.value = false
  }

  function onPointerDown(event: PointerEvent) {
    if (event.button !== 0) return
    pointerId = event.pointerId
    startX = event.clientX
    hasDragged = false
  }
  function onPointerMove(event: PointerEvent) {
    if (event.pointerId !== pointerId) return
    // 창 밖에서 버튼을 뗀 마우스
    if (event.buttons === 0) return release()
    const dx = event.clientX - startX
    if (!isDragging.value) {
      if (Math.abs(dx) < DRAG_START_PX) return
      isDragging.value = true
      hasDragged = true
      ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
    }
    dragX.value = dx
  }
  function onPointerUp(event: PointerEvent) {
    if (event.pointerId !== pointerId) return
    if (isDragging.value) turn.value = snapTurn(turn.value, dragX.value, count)
    release()
  }

  /** 끌고 난 뒤에 따라오는 click 은 무시한다. */
  function onCardClick(index: number) {
    if (!hasDragged) go(index)
  }

  function onKeydown(event: KeyboardEvent) {
    const actions: Record<string, () => number> = {
      ArrowRight: next,
      ArrowLeft: prev,
      Home: () => go(0),
      End: () => go(count - 1),
    }
    const action = actions[event.key]
    if (!action || event.altKey || event.ctrlKey || event.metaKey) return
    event.preventDefault()
    action()
  }

  const handlers = {
    pointerdown: onPointerDown,
    pointermove: onPointerMove,
    pointerup: onPointerUp,
    // 세로로 밀어 페이지가 스크롤되면 브라우저가 취소한다. 카드는 그대로 둔다.
    pointercancel: release,
  }

  return { angle, current, isDragging, next, prev, onCardClick, onKeydown, handlers }
}
